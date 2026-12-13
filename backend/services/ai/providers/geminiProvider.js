const { ChatGoogleGenerativeAI } = require("@langchain/google-genai");
const { parseModelList, createRotationalChatProvider } = require("./baseProvider");

const DEFAULT_GEMINI_MODEL = "gemini-2.5-flash-lite";

const parseGeminiModels = (env = process.env) =>
  parseModelList(env.GEMINI_MODEL_LIST || env.GEMINI_MODEL, DEFAULT_GEMINI_MODEL);

const createGeminiProvider = ({
  apiKey = process.env.GEMINI_API_KEY,
  models = parseGeminiModels(),
  temperature = 0.4,
  modelFactory = null,
} = {}) =>
  createRotationalChatProvider({
    name: "gemini",
    apiKey,
    models,
    defaultModel: DEFAULT_GEMINI_MODEL,
    temperature,
    modelFactory,
    createChatModel: (config) => new ChatGoogleGenerativeAI(config),
  });

module.exports = {
  DEFAULT_GEMINI_MODEL,
  parseGeminiModels,
  createGeminiProvider,
};
