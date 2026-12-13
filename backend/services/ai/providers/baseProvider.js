const { HumanMessage, SystemMessage } = require("@langchain/core/messages");
const { ErrorCategory, AIServiceError } = require("../errorClassifier");

const parseModelList = (rawList, fallbackModel) => {
  const models = (rawList || fallbackModel || "")
    .split(",")
    .map((m) => m.trim())
    .filter(Boolean);
  return models.length > 0 ? models : [fallbackModel];
};

const extractMessageText = (response) => {
  const content = response?.content;
  if (typeof content === "string") {
    return content;
  }
  if (Array.isArray(content)) {
    return content
      .map((part) => (typeof part === "string" ? part : part?.text || ""))
      .join("");
  }
  return "";
};

const isKeyConfigured = (apiKey) => {
  const trimmed = (apiKey || "").trim();
  return Boolean(trimmed) && !trimmed.startsWith("your_");
};

/**
 * Shared LangChain chat provider wrapper with round-robin model rotation
 * and `maxRetries: 0` so all retry/timeout control stays in `providerRouter`.
 */
const createRotationalChatProvider = ({
  name,
  apiKey,
  models,
  defaultModel,
  temperature = 0.4,
  createChatModel,
  modelFactory = null,
}) => {
  const modelList = Array.isArray(models) && models.length > 0 ? [...models] : [defaultModel];
  let currentModelIndex = 0;

  const isConfigured = () => isKeyConfigured(apiKey);
  const getModels = () => [...modelList];

  const selectNextModel = () => {
    const selected = modelList[currentModelIndex % modelList.length];
    currentModelIndex = (currentModelIndex + 1) % modelList.length;
    return selected;
  };

  const resetRotation = () => {
    currentModelIndex = 0;
  };

  const buildChatModel = (modelName) => {
    const config = {
      model: modelName,
      apiKey: (apiKey || "").trim(),
      temperature,
      maxRetries: 0,
    };
    return typeof modelFactory === "function"
      ? modelFactory(config)
      : createChatModel(config);
  };

  const generate = async ({ systemPrompt, userPrompt, signal, modelOverride = null }) => {
    if (!isConfigured()) {
      throw new AIServiceError({
        message: `AI provider "${name}" is not configured.`,
        category: ErrorCategory.AUTH_CONFIG,
        statusCode: 500,
        provider: name,
        retryable: false,
        skipProvider: true,
      });
    }

    const modelName = modelOverride || selectNextModel();
    const chatModel = buildChatModel(modelName);
    const messages = [];
    if (systemPrompt) {
      messages.push(new SystemMessage(systemPrompt));
    }
    messages.push(new HumanMessage(userPrompt));

    let response;
    try {
      response = await chatModel.invoke(messages, signal ? { signal } : undefined);
    } catch (err) {
      if (err && typeof err === "object") {
        if (!err.model) err.model = modelName;
        if (!err.provider) err.provider = name;
      }
      throw err;
    }
    const text = extractMessageText(response);

    if (!text || !text.trim()) {
      throw new AIServiceError({
        message: `Empty response received from ${name} model "${modelName}".`,
        category: ErrorCategory.TRANSIENT,
        statusCode: 502,
        provider: name,
        model: modelName,
        retryable: true,
      });
    }

    return {
      text,
      provider: name,
      model: modelName,
    };
  };

  return {
    name,
    isConfigured,
    getModels,
    selectNextModel,
    resetRotation,
    generate,
  };
};

module.exports = {
  parseModelList,
  extractMessageText,
  isKeyConfigured,
  createRotationalChatProvider,
};
