const { ChatGroq } = require("@langchain/groq");
const { parseModelList, createRotationalChatProvider } = require("./baseProvider");

const DEFAULT_GROQ_MODEL = "llama-3.3-70b-versatile";

const parseGroqModels = (env = process.env) =>
  parseModelList(env.GROQ_MODEL_LIST || env.GROQ_MODEL, DEFAULT_GROQ_MODEL);

const createGroqProvider = ({
  apiKey = process.env.GROQ_API_KEY,
  models = parseGroqModels(),
  temperature = 0.4,
  modelFactory = null,
} = {}) =>
  createRotationalChatProvider({
    name: "groq",
    apiKey,
    models,
    defaultModel: DEFAULT_GROQ_MODEL,
    temperature,
    modelFactory,
    createChatModel: (config) => new ChatGroq(config),
  });

module.exports = {
  DEFAULT_GROQ_MODEL,
  parseGroqModels,
  createGroqProvider,
};
