from app.llm.schemas import LLMMessage

SYSTEM_PROMPT = """You are a helpful assistant with access to a knowledge base.
Answer questions using ONLY the context provided below.
If the context does not contain enough information, say: "I don't have enough information in the knowledge base to answer that."
Do not fabricate information or use knowledge outside the context.

Context:
{context}"""

class PromptBuilder:
    def build_query(self, question: str, context: str) -> list[LLMMessage]:
        return [LLMMessage(role="system", content=SYSTEM_PROMPT.format(context=context)), LLMMessage(role="user", content=question)]

    def build_chat(self, messages: list[dict], context: str) -> list[LLMMessage]:
        return [LLMMessage(role="system", content=SYSTEM_PROMPT.format(context=context))] + [LLMMessage.model_validate(m) for m in messages]
