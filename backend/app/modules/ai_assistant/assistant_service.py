"""
Assistant Session Manager & Coordinator (Member 4 - D27/D28).

Maintains persistent conversation history in SQLite/PostgreSQL database,
coordinates with AgenticGeminiService, generates clean conversation titles,
and formats structured message history with citations.
"""

import re
import uuid
import logging
from typing import Dict, List, Optional, Tuple, Any
from datetime import datetime, timezone

from sqlalchemy.orm import Session
from app.database.connection import SessionLocal
from app.database.models.conversation import Conversation, ConversationMessage
from app.schemas.assistant import (
    AssistantMessage,
    AssistantChatData,
    ToolExecutionRecord,
    ConversationSummary
)
from app.modules.ai_assistant.gemini_service import gemini_service

logger = logging.getLogger("agrimind.ai_assistant.service")


def clean_text_for_speech(text: str) -> str:
    """
    Strips markdown formatting, bold stars, URLs, code blocks, citations,
    and converts bullet lists into conversational spoken sentences.
    """
    if not text:
        return ""
    # Remove code blocks
    s = re.sub(r"```[\s\S]*?```", "", text)
    # Remove inline code
    s = re.sub(r"`([^`]+)`", r"\1", s)
    # Remove citation brackets like [1], [Source: ...], [page ...]
    s = re.sub(r"\[(?:\d+|Source:[^\]]+|Page[^\]]+)\]", "", s, flags=re.IGNORECASE)
    # Remove markdown links [title](url) -> title
    s = re.sub(r"\[([^\]]+)\]\([^\)]+\)", r"\1", s)
    # Remove markdown header hashes
    s = re.sub(r"^\s*#+\s*", "", s, flags=re.MULTILINE)
    # Remove bold/italic markers
    s = re.sub(r"\*\*([^*]+)\*\*", r"\1", s)
    s = re.sub(r"\*([^*]+)\*", r"\1", s)
    s = re.sub(r"__([^_]+)__", r"\1", s)
    # Convert numbered items (e.g. 1. Nitrogen – 50 kg) into clean natural pauses
    s = re.sub(r"^\s*(\d+)\.\s*", r"\1: ", s, flags=re.MULTILINE)
    # Convert bullet points into natural pauses
    s = re.sub(r"^\s*[-*•]\s*", "", s, flags=re.MULTILINE)
    # Collapse multiple newlines into single sentence break
    s = re.sub(r"\n+", ". ", s)
    # Collapse duplicate punctuation
    s = re.sub(r"\s*([.,;])\s*", r"\1 ", s)
    s = re.sub(r"\.{2,}", ".", s)
    s = re.sub(r"\s+", " ", s)
    return s.strip()


def clean_title_from_prompt(prompt: str) -> str:
    """
    Generates a concise, farmer-friendly conversation title from the first question.
    Example: 'My tomato leaves are turning yellow. What should I do?' -> 'Tomato Leaves Turning Yellow'
    """
    cleaned = prompt.strip()
    # Strip common leading greetings or filler phrases
    cleaned = re.sub(
        r"^(namaste|hello|hi|please|can you tell me|can you explain|how do i|how can i|how to|what is the|what are the)\s+",
        "",
        cleaned,
        flags=re.IGNORECASE
    ).strip()

    # Take first sentence or first 45 characters
    first_sentence = re.split(r"[.?!;\n]", cleaned)[0].strip()
    if not first_sentence:
        first_sentence = cleaned[:45].strip()

    # Truncate to max 45 chars at word boundary
    if len(first_sentence) > 45:
        first_sentence = first_sentence[:45].rsplit(" ", 1)[0].strip()

    # Capitalize title words cleanly
    title = first_sentence.capitalize()
    return title if title else "Agricultural Inquiry"


class AssistantService:
    def __init__(self):
        # In-memory session cache for fast lookups & test fallback
        self._sessions: Dict[str, List[AssistantMessage]] = {}

    def get_or_create_conversation_id(self, conv_id: Optional[str] = None) -> str:
        """Returns valid conversation_id or generates a new UUID."""
        if conv_id and conv_id.strip():
            return conv_id
        return str(uuid.uuid4())

    def create_conversation(
        self,
        title: Optional[str] = None,
        user_id: Optional[str] = None
    ) -> ConversationSummary:
        """Explicitly creates and persists a new conversation in the database."""
        conv_id = str(uuid.uuid4())
        initial_title = title.strip() if title and title.strip() else "New Conversation"

        now = datetime.now(timezone.utc)
        if SessionLocal:
            db: Session = SessionLocal()
            try:
                conv = Conversation(
                    id=conv_id,
                    user_id=user_id,
                    title=initial_title,
                    created_at=now,
                    updated_at=now
                )
                db.add(conv)
                db.commit()
                db.refresh(conv)
            except Exception as e:
                db.rollback()
                logger.error(f"Failed to create conversation in DB: {e}")
            finally:
                db.close()

        self._sessions[conv_id] = []
        return ConversationSummary(
            id=conv_id,
            title=initial_title,
            created_at=now.isoformat(),
            updated_at=now.isoformat(),
            message_count=0
        )

    def list_conversations(self, user_id: Optional[str] = None) -> List[ConversationSummary]:
        """Lists all stored conversations, ordered by most recently updated first."""
        results: List[ConversationSummary] = []
        if SessionLocal:
            db: Session = SessionLocal()
            try:
                query = db.query(Conversation)
                if user_id:
                    query = query.filter((Conversation.user_id == user_id) | (Conversation.user_id.is_(None)))
                conversations = query.order_by(Conversation.updated_at.desc()).all()

                for c in conversations:
                    results.append(
                        ConversationSummary(
                            id=c.id,
                            title=c.title or "New Conversation",
                            created_at=c.created_at.isoformat() if c.created_at else "",
                            updated_at=c.updated_at.isoformat() if c.updated_at else "",
                            message_count=len(c.messages) if c.messages else 0
                        )
                    )
            except Exception as e:
                logger.error(f"Error listing conversations from DB: {e}")
            finally:
                db.close()

        # If DB had no records or failed, include any active in-memory sessions
        db_ids = {r.id for r in results}
        for cid, msgs in self._sessions.items():
            if cid not in db_ids and len(msgs) > 0:
                first_prompt = msgs[0].content if msgs else "New Conversation"
                results.append(
                    ConversationSummary(
                        id=cid,
                        title=clean_title_from_prompt(first_prompt),
                        created_at=msgs[0].created_at if msgs else datetime.now(timezone.utc).isoformat(),
                        updated_at=msgs[-1].created_at if msgs else datetime.now(timezone.utc).isoformat(),
                        message_count=len(msgs)
                    )
                )

        return results

    def get_conversation_history(
        self,
        conversation_id: str
    ) -> Tuple[Optional[str], List[AssistantMessage]]:
        """
        Retrieves complete conversation title and message history from database.
        Falls back to in-memory session if DB has no record.
        """
        title: Optional[str] = None
        messages: List[AssistantMessage] = []

        if SessionLocal:
            db: Session = SessionLocal()
            try:
                conv = db.query(Conversation).filter(Conversation.id == conversation_id).first()
                if conv:
                    title = conv.title
                    for m in conv.messages:
                        messages.append(
                            AssistantMessage(
                                id=m.id,
                                role=m.role,
                                content=m.content,
                                citations=m.citations,
                                tools_executed=[],
                                created_at=m.created_at.isoformat() if m.created_at else ""
                            )
                        )
            except Exception as e:
                logger.error(f"Failed querying conversation history for '{conversation_id}': {e}")
            finally:
                db.close()

        # Fallback to in-memory cache if DB returned empty
        if not messages and conversation_id in self._sessions:
            messages = self._sessions[conversation_id]
            if messages:
                title = clean_title_from_prompt(messages[0].content)

        return title, messages

    def get_session_history(self, conversation_id: str) -> List[AssistantMessage]:
        """Backward-compatible helper returning list of messages."""
        _, msgs = self.get_conversation_history(conversation_id)
        return msgs

    def rename_conversation(self, conversation_id: str, new_title: str) -> bool:
        """Renames a conversation in the database."""
        success = False
        clean_title = new_title.strip()
        if not clean_title:
            return False

        if SessionLocal:
            db: Session = SessionLocal()
            try:
                conv = db.query(Conversation).filter(Conversation.id == conversation_id).first()
                if conv:
                    conv.title = clean_title
                    conv.updated_at = datetime.now(timezone.utc)
                    db.commit()
                    success = True
            except Exception as e:
                db.rollback()
                logger.error(f"Failed to rename conversation '{conversation_id}': {e}")
            finally:
                db.close()

        return success

    def delete_conversation(self, conversation_id: str) -> bool:
        """Deletes a conversation and its messages from database and memory."""
        success = False
        if SessionLocal:
            db: Session = SessionLocal()
            try:
                conv = db.query(Conversation).filter(Conversation.id == conversation_id).first()
                if conv:
                    db.delete(conv)
                    db.commit()
                    success = True
            except Exception as e:
                db.rollback()
                logger.error(f"Failed to delete conversation '{conversation_id}': {e}")
            finally:
                db.close()

        if conversation_id in self._sessions:
            del self._sessions[conversation_id]
            success = True

        return success

    def process_chat_turn(
        self,
        prompt: str,
        conversation_id: Optional[str] = None,
        farm_id: Optional[str] = None,
        user_id: Optional[str] = None,
        language: str = "en",
        input_mode: str = "text"
    ) -> AssistantChatData:
        """
        Processes a single chat turn:
        1. Ensures conversation exists in DB; generates smart title on first message.
        2. Persists incoming user message.
        3. Loads recent conversational history (up to last 8 turns) for LLM context.
        4. Invokes AgenticGeminiService to run LLM reasoning and tool dispatching.
        5. Persists assistant message with extracted citations.
        6. Returns structured AssistantChatData.
        """
        active_conv_id = self.get_or_create_conversation_id(conversation_id)
        now_utc = datetime.now(timezone.utc)
        now_str = now_utc.isoformat()

        # Ensure conversation exists in DB
        db: Optional[Session] = SessionLocal() if SessionLocal else None
        db_conv: Optional[Conversation] = None

        if db:
            try:
                db_conv = db.query(Conversation).filter(Conversation.id == active_conv_id).first()
                if not db_conv:
                    # Create new conversation with title generated from initial question
                    gen_title = clean_title_from_prompt(prompt)
                    db_conv = Conversation(
                        id=active_conv_id,
                        user_id=user_id,
                        title=gen_title,
                        created_at=now_utc,
                        updated_at=now_utc
                    )
                    db.add(db_conv)
                    db.commit()
                    db.refresh(db_conv)
                elif db_conv.title in ("New Conversation", "Agricultural Inquiry", None) or not db_conv.messages:
                    # Update title if it was placeholder
                    db_conv.title = clean_title_from_prompt(prompt)
                    db_conv.updated_at = now_utc
                    db.commit()
            except Exception as e:
                db.rollback()
                logger.error(f"Error ensuring conversation in DB: {e}")

        # 1. Persist User Message in DB
        user_msg_id = str(uuid.uuid4())
        if db:
            try:
                db_user_msg = ConversationMessage(
                    id=user_msg_id,
                    conversation_id=active_conv_id,
                    role="user",
                    content=prompt,
                    created_at=now_utc
                )
                db.add(db_user_msg)
                if db_conv:
                    db_conv.updated_at = now_utc
                db.commit()
            except Exception as e:
                db.rollback()
                logger.error(f"Failed to persist user message: {e}")

        # Maintain in-memory session list
        if active_conv_id not in self._sessions:
            self._sessions[active_conv_id] = []
        user_msg = AssistantMessage(
            id=user_msg_id,
            role="user",
            content=prompt,
            tools_executed=[],
            created_at=now_str
        )
        self._sessions[active_conv_id].append(user_msg)

        # 2. Assemble recent conversation history for LLM (up to 8 messages)
        history_dicts: List[Dict[str, str]] = []
        if db and db_conv and db_conv.messages:
            # Load messages from DB excluding the current message
            past_msgs = [m for m in db_conv.messages if m.id != user_msg_id]
            for m in past_msgs[-8:]:
                history_dicts.append({"role": m.role, "content": m.content})
        else:
            # In-memory fallback
            for m in self._sessions[active_conv_id][:-1]:
                history_dicts.append({"role": m.role, "content": m.content})

        effective_user_id = user_id or (db_conv.user_id if db_conv else None) or "default-farmer"

        # Check for explicit farmer memory commands (e.g. "Remember that...", "Forget...", "Show what you remember")
        from app.modules.ai_assistant.memory_service import memory_service
        mem_command_reply = memory_service.handle_conversational_command(
            user_id=effective_user_id,
            prompt=prompt,
            conversation_id=active_conv_id
        )

        if mem_command_reply:
            reply_text = mem_command_reply
            tools_executed = []
            provider = "farmer-memory"
            citations: List[Dict[str, Any]] = []
        else:
            # 3. Execute reasoning and tool calling loop enriched with farmer memory
            reply_text, tools_executed, provider = gemini_service.run_turn(
                prompt=prompt,
                conversation_history=history_dicts,
                farm_id=farm_id,
                user_id=effective_user_id,
                language=language
            )

            # Auto-extract and persist agricultural facts from dialogue
            try:
                memory_service.extract_and_persist_facts(
                    user_id=effective_user_id,
                    user_prompt=prompt,
                    conversation_id=active_conv_id
                )
            except Exception as e:
                logger.error(f"Error auto-extracting memory facts: {e}")

            # 4. Extract citations from executed tools
            citations: List[Dict[str, Any]] = []
            for t in tools_executed:
                if t.tool == "query_agricultural_rag" and t.result:
                    c_list = t.result.get("citations", [])
                    if isinstance(c_list, list):
                        citations.extend(c_list)

        # 5. Persist Assistant Message in DB
        asst_msg_id = str(uuid.uuid4())
        asst_now_utc = datetime.now(timezone.utc)
        if db:
            try:
                db_asst_msg = ConversationMessage(
                    id=asst_msg_id,
                    conversation_id=active_conv_id,
                    role="assistant",
                    content=reply_text,
                    created_at=asst_now_utc
                )
                db_asst_msg.citations = citations
                db.add(db_asst_msg)
                if db_conv:
                    db_conv.updated_at = asst_now_utc
                db.commit()
            except Exception as e:
                db.rollback()
                logger.error(f"Failed to persist assistant message: {e}")
            finally:
                db.close()

        # In-memory cache update
        asst_msg = AssistantMessage(
            id=asst_msg_id,
            role="assistant",
            content=reply_text,
            tools_executed=tools_executed,
            citations=citations,
            created_at=asst_now_utc.isoformat()
        )
        self._sessions[active_conv_id].append(asst_msg)

        logger.info(
            f"Chat turn completed for conv '{active_conv_id}': "
            f"{len(tools_executed)} tools executed via {provider}."
        )

        speech_text = clean_text_for_speech(reply_text)

        return AssistantChatData(
            conversation_id=active_conv_id,
            reply=reply_text,
            speech_text=speech_text,
            language=language,
            input_mode=input_mode,
            tools_executed=tools_executed,
            citations=citations,
            provider=provider,
            created_at=asst_msg.created_at
        )

    def reset_conversation(self, conversation_id: str) -> bool:
        """Clears memory and records for a specific conversation session."""
        return self.delete_conversation(conversation_id)


# Singleton instance
assistant_service = AssistantService()
