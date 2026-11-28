"""
Farmer Memory Management & Automatic Fact Extraction Service (Member 4 - D29).

Provides:
- Persistent memory storage & retrieval strictly isolated by user_id
- Automatic extraction of agricultural facts from conversation dialogue
- Explicit memory commands: 'Remember that...', 'Forget...', 'What do you remember...'
- Injection of farmer context into AI assistant reasoning
"""

import re
import json
import uuid
import logging
from typing import List, Dict, Any, Optional, Tuple
from datetime import datetime, timezone

from sqlalchemy.orm import Session
from app.database.connection import SessionLocal
from app.database.models.farmer_memory import FarmerMemory, FarmerMemorySettings
from app.schemas.farmer_memory import MemoryItem, MemorySettings
from app.core.config import settings

logger = logging.getLogger("agrimind.ai_assistant.memory")

# Agricultural categories recognized by the memory system
VALID_CATEGORIES = {
    "farm_details": "Farm Details (Location, Area, Soil, Water, Irrigation)",
    "crop_details": "Crop Details (Crops Cultivated, Varieties, Season, Stages)",
    "farming_preferences": "Farming Preferences (Organic/Conventional, Practices, Units)",
    "agricultural_history": "Agricultural History (Recurring Problems, Past Harvests, Goals)"
}


class FarmerMemoryService:
    def __init__(self):
        self._cache: Dict[str, List[MemoryItem]] = {}

    def get_memories(
        self,
        user_id: str,
        category: Optional[str] = None
    ) -> List[MemoryItem]:
        """Retrieves all stored memories for a specific farmer, optionally filtered by category."""
        memories: List[MemoryItem] = []
        if not user_id:
            return memories

        if SessionLocal:
            db: Session = SessionLocal()
            try:
                query = db.query(FarmerMemory).filter(FarmerMemory.user_id == user_id)
                if category:
                    query = query.filter(FarmerMemory.category == category)
                records = query.order_by(FarmerMemory.updated_at.desc()).all()

                for r in records:
                    memories.append(
                        MemoryItem(
                            id=r.id,
                            user_id=r.user_id,
                            category=r.category,
                            key=r.key,
                            value=r.value,
                            source_conversation_id=r.source_conversation_id,
                            confidence=r.confidence,
                            verification_status=r.verification_status,
                            created_at=r.created_at.isoformat() if r.created_at else None,
                            updated_at=r.updated_at.isoformat() if r.updated_at else None,
                        )
                    )
            except Exception as e:
                logger.error(f"Error fetching memories for user '{user_id}': {e}")
            finally:
                db.close()

        return memories

    def get_memory_by_id(self, user_id: str, memory_id: str) -> Optional[MemoryItem]:
        """Retrieves a single memory item ensuring user authorization."""
        if not user_id or not memory_id:
            return None

        if SessionLocal:
            db: Session = SessionLocal()
            try:
                record = db.query(FarmerMemory).filter(
                    FarmerMemory.id == memory_id,
                    FarmerMemory.user_id == user_id
                ).first()
                if record:
                    return MemoryItem(
                        id=record.id,
                        user_id=record.user_id,
                        category=record.category,
                        key=record.key,
                        value=record.value,
                        source_conversation_id=record.source_conversation_id,
                        confidence=record.confidence,
                        verification_status=record.verification_status,
                        created_at=record.created_at.isoformat() if record.created_at else None,
                        updated_at=record.updated_at.isoformat() if record.updated_at else None,
                    )
            finally:
                db.close()
        return None

    def upsert_memory(
        self,
        user_id: str,
        category: str,
        key: str,
        value: str,
        source_conversation_id: Optional[str] = None,
        verification_status: str = "VERIFIED",
        confidence: float = 1.0
    ) -> Optional[MemoryItem]:
        """
        Idempotently inserts or updates a farmer memory by (user_id, key).
        If the farmer provides an updated value (e.g. 2 acres -> 3 acres),
        the existing record is updated rather than duplicated.
        """
        if not user_id or not key or not value:
            return None

        clean_cat = category if category in VALID_CATEGORIES else "farm_details"
        clean_key = key.strip().lower().replace(" ", "_")
        clean_val = value.strip()
        now = datetime.now(timezone.utc)

        if SessionLocal:
            db: Session = SessionLocal()
            try:
                existing = db.query(FarmerMemory).filter(
                    FarmerMemory.user_id == user_id,
                    FarmerMemory.key == clean_key
                ).first()

                if existing:
                    existing.value = clean_val
                    existing.category = clean_cat
                    existing.source_conversation_id = source_conversation_id or existing.source_conversation_id
                    existing.verification_status = verification_status
                    existing.confidence = confidence
                    existing.updated_at = now
                    db.commit()
                    db.refresh(existing)
                    rec = existing
                else:
                    new_mem = FarmerMemory(
                        id=str(uuid.uuid4()),
                        user_id=user_id,
                        category=clean_cat,
                        key=clean_key,
                        value=clean_val,
                        source_conversation_id=source_conversation_id,
                        confidence=confidence,
                        verification_status=verification_status,
                        created_at=now,
                        updated_at=now
                    )
                    db.add(new_mem)
                    db.commit()
                    db.refresh(new_mem)
                    rec = new_mem

                return MemoryItem(
                    id=rec.id,
                    user_id=rec.user_id,
                    category=rec.category,
                    key=rec.key,
                    value=rec.value,
                    source_conversation_id=rec.source_conversation_id,
                    confidence=rec.confidence,
                    verification_status=rec.verification_status,
                    created_at=rec.created_at.isoformat() if rec.created_at else None,
                    updated_at=rec.updated_at.isoformat() if rec.updated_at else None,
                )
            except Exception as e:
                db.rollback()
                logger.error(f"Error upserting memory for user '{user_id}': {e}")
            finally:
                db.close()

        return None

    def delete_memory(self, user_id: str, memory_id: str) -> bool:
        """Deletes a single memory for an authorized farmer."""
        if not user_id or not memory_id:
            return False

        success = False
        if SessionLocal:
            db: Session = SessionLocal()
            try:
                mem = db.query(FarmerMemory).filter(
                    FarmerMemory.id == memory_id,
                    FarmerMemory.user_id == user_id
                ).first()
                if mem:
                    db.delete(mem)
                    db.commit()
                    success = True
            except Exception as e:
                db.rollback()
                logger.error(f"Error deleting memory '{memory_id}': {e}")
            finally:
                db.close()
        return success

    def delete_memory_by_key(self, user_id: str, key_substr: str) -> List[str]:
        """Deletes memories matching key substring (e.g. 'crop', 'land', 'area')."""
        deleted_keys: List[str] = []
        if not user_id or not key_substr:
            return deleted_keys

        clean = key_substr.strip().lower().replace(" ", "_")
        if SessionLocal:
            db: Session = SessionLocal()
            try:
                mems = db.query(FarmerMemory).filter(
                    FarmerMemory.user_id == user_id,
                    FarmerMemory.key.ilike(f"%{clean}%")
                ).all()
                for m in mems:
                    deleted_keys.append(m.key)
                    db.delete(m)
                db.commit()
            except Exception as e:
                db.rollback()
                logger.error(f"Error deleting memories by key '{key_substr}': {e}")
            finally:
                db.close()
        return deleted_keys

    def clear_all_memories(self, user_id: str) -> int:
        """Clears all memories for a user."""
        if not user_id:
            return 0

        count = 0
        if SessionLocal:
            db: Session = SessionLocal()
            try:
                records = db.query(FarmerMemory).filter(FarmerMemory.user_id == user_id).all()
                count = len(records)
                for r in records:
                    db.delete(r)
                db.commit()
            except Exception as e:
                db.rollback()
                logger.error(f"Error clearing memories for user '{user_id}': {e}")
            finally:
                db.close()
        return count

    def get_settings(self, user_id: str) -> MemorySettings:
        """Retrieves automatic memory extraction settings."""
        if SessionLocal and user_id:
            db: Session = SessionLocal()
            try:
                s = db.query(FarmerMemorySettings).filter(FarmerMemorySettings.user_id == user_id).first()
                if s:
                    return MemorySettings(
                        user_id=s.user_id,
                        auto_memory_enabled=s.auto_memory_enabled,
                        updated_at=s.updated_at.isoformat() if s.updated_at else None
                    )
            finally:
                db.close()

        return MemorySettings(user_id=user_id or "default", auto_memory_enabled=True)

    def update_settings(self, user_id: str, auto_memory_enabled: bool) -> MemorySettings:
        """Updates automatic memory collection toggle."""
        now = datetime.now(timezone.utc)
        if SessionLocal and user_id:
            db: Session = SessionLocal()
            try:
                s = db.query(FarmerMemorySettings).filter(FarmerMemorySettings.user_id == user_id).first()
                if s:
                    s.auto_memory_enabled = auto_memory_enabled
                    s.updated_at = now
                    db.commit()
                    db.refresh(s)
                else:
                    s = FarmerMemorySettings(
                        id=str(uuid.uuid4()),
                        user_id=user_id,
                        auto_memory_enabled=auto_memory_enabled,
                        created_at=now,
                        updated_at=now
                    )
                    db.add(s)
                    db.commit()
                    db.refresh(s)
                return MemorySettings(
                    user_id=s.user_id,
                    auto_memory_enabled=s.auto_memory_enabled,
                    updated_at=s.updated_at.isoformat() if s.updated_at else None
                )
            finally:
                db.close()

        return MemorySettings(user_id=user_id, auto_memory_enabled=auto_memory_enabled)

    # ------------------------------------------------------------------------
    # Memory Commands Handling (e.g. "Remember that...", "Forget...", "Show memory")
    # ------------------------------------------------------------------------
    def handle_conversational_command(
        self,
        user_id: str,
        prompt: str,
        conversation_id: Optional[str] = None
    ) -> Optional[str]:
        """
        Intercepts explicit natural language memory commands.
        Returns a confirmation response if handled, or None if regular chat.
        """
        lower = prompt.strip().lower()

        # 1. "Show what you remember about my farm" / "View memory" / "What is my farm profile"
        if re.search(r"\b(show|view|tell me|what do you remember|what is stored|my farm profile)\b.*\b(remember|memory|profile|farm details|about my farm)\b", lower) or lower in ("show memory", "my memory", "what do you remember?"):
            mems = self.get_memories(user_id)
            if not mems:
                return (
                    "Namaste! I do not have any stored facts about your farm yet.\n\n"
                    "You can tell me details like your crops, land area, location, or soil type "
                    "(e.g., *'I grow tomatoes on 2 acres in Karnataka'*), and I will remember them for future consultations."
                )
            
            lines = ["Namaste! Here is what I currently remember about your farm:\n"]
            grouped: Dict[str, List[MemoryItem]] = {}
            for m in mems:
                grouped.setdefault(m.category, []).append(m)

            for cat, items in grouped.items():
                cat_title = VALID_CATEGORIES.get(cat, cat.replace("_", " ").title())
                lines.append(f"**{cat_title}**")
                for it in items:
                    key_display = it.key.replace("_", " ").title()
                    lines.append(f"• **{key_display}**: {it.value}")
                lines.append("")

            lines.append("You can ask me to update or forget any of these details anytime!")
            return "\n".join(lines).strip()

        # 2. "Forget [key/all]" / "Delete my crop memory"
        forget_match = re.search(r"\b(?:forget|delete|remove|clear)\b\s+(?:my\s+)?(crop|crops|farm area|land area|soil|location|irrigation|all memories|everything|memory)?", lower)
        if forget_match:
            target = forget_match.group(1) or ""
            if "all" in target or "everything" in target:
                count = self.clear_all_memories(user_id)
                return f"Namaste! I have cleared all {count} saved memories about your farm."
            elif target:
                deleted = self.delete_memory_by_key(user_id, target)
                if deleted:
                    keys_str = ", ".join(k.replace("_", " ").title() for k in deleted)
                    return f"Namaste! I have forgotten your saved {keys_str} information as requested."
                else:
                    return f"Namaste! I didn't find any saved memory matching '{target}' to forget."

        # 3. Explicit "Remember that..." or "Please note that..."
        remember_match = re.search(r"\b(?:remember\s+that|please\s+remember|note\s+that|save\s+that)\s+(.+)", prompt, flags=re.IGNORECASE)
        if remember_match:
            fact_statement = remember_match.group(1).strip()
            extracted = self._extract_facts_from_text(fact_statement)
            if extracted:
                saved_msgs = []
                for cat, key, val in extracted:
                    self.upsert_memory(
                        user_id=user_id,
                        category=cat,
                        key=key,
                        value=val,
                        source_conversation_id=conversation_id,
                        verification_status="USER_EXPLICIT"
                    )
                    saved_msgs.append(f"**{key.replace('_', ' ').title()}**: {val}")
                return (
                    "Namaste! I have recorded this in your farm memory:\n" +
                    "\n".join(f"• {m}" for m in saved_msgs) +
                    "\n\nI will use this context in our future consultations!"
                )
            else:
                # Store general agricultural goal or note
                self.upsert_memory(
                    user_id=user_id,
                    category="agricultural_history",
                    key="farmer_note",
                    value=fact_statement,
                    source_conversation_id=conversation_id,
                    verification_status="USER_EXPLICIT"
                )
                return f"Namaste! I have remembered: *'{fact_statement}'* in your farm profile."

        return None

    # ------------------------------------------------------------------------
    # Automatic Extraction Engine
    # ------------------------------------------------------------------------
    def extract_and_persist_facts(
        self,
        user_id: str,
        user_prompt: str,
        conversation_id: Optional[str] = None
    ) -> List[Tuple[str, str, str]]:
        """
        Analyzes farmer dialogue for useful, factual agricultural profile details.
        Updates existing facts on corrections (e.g. 2 acres -> 3 acres).
        Guarantees hypothetical or question-based statements are ignored.
        """
        if not user_id or not user_prompt:
            return []

        # Check if auto memory is enabled
        settings = self.get_settings(user_id)
        if not settings.auto_memory_enabled:
            return []

        # Skip hypothetical queries
        lower = user_prompt.lower()
        if any(h in lower for h in ["what if", "suppose", "hypothetically", "if a farmer", "assuming"]):
            return []

        # Run extraction
        extracted = self._extract_facts_from_text(user_prompt)
        for cat, key, val in extracted:
            self.upsert_memory(
                user_id=user_id,
                category=cat,
                key=key,
                value=val,
                source_conversation_id=conversation_id,
                verification_status="AUTO_EXTRACTED"
            )
            logger.info(f"Auto-extracted memory for user '{user_id}': [{cat}] {key} = {val}")

        return extracted

    def _extract_facts_from_text(self, text: str) -> List[Tuple[str, str, str]]:
        """
        Rule-based pattern extractor for high-confidence Indian agricultural profile facts.
        Returns list of (category, key, value) tuples.
        """
        facts: List[Tuple[str, str, str]] = []
        lower = text.lower()

        # 1. Land Area (e.g. '2 acres', '5 bigha', '1.5 hectares')
        area_match = re.search(
            r"(?:i have|farm is|land area is|on|my farm is|cultivating|own|to|expanded to|increased to|now have|now)\s+([0-9]+(?:\.[0-9]+)?\s*(?:acres?|bigha|hectares?|guntha|cent))",
            lower
        )
        if area_match:
            facts.append(("farm_details", "land_area", area_match.group(1).title()))

        # 2. Location (e.g. 'in Karnataka', 'in Nashik', 'in Mandya district', 'from Tamil Nadu')
        loc_match = re.search(
            r"(?:located in|farm is in|\bin|\bfrom)\s+([a-zA-Z]+(?:\s+(?!with|using|and|having|where|for|on)[a-zA-Z]+)?(?:\s+(?:district|state|taluka|village))?)(?=\s+(?:with|using|and|having|where|for|on|\.|\,|$))",
            text,
            flags=re.IGNORECASE
        )
        if loc_match:
            candidate = loc_match.group(1).strip()
            # Exclude non-location words
            if candidate.lower() not in {"general", "detail", "simple", "morning", "evening", "kharif", "rabi", "summer", "winter", "advance", "acres", "field"}:
                facts.append(("farm_details", "farm_location", candidate.title()))

        # 3. Crops (e.g. 'I grow tomatoes', 'I cultivate paddy', 'planting ragi', 'my crops are maize and soybean')
        crop_match = re.search(
            r"(?:i grow|i cultivate|i plant|cultivating|planting|growing|my crops? (?:are|is))\s+([a-zA-Z,\s]+?)(?:\s+(?:on|in|using|for|with|\.|\n|$))",
            text,
            flags=re.IGNORECASE
        )
        if crop_match:
            crops_str = crop_match.group(1).strip()
            # Clean and filter common crop words
            recognized_crops = []
            for token in re.split(r"[,&]|\band\b", crops_str):
                c = token.strip().capitalize()
                if c.lower() in {
                    "tomato", "tomatoes", "ragi", "paddy", "rice", "maize", "corn",
                    "wheat", "cotton", "soybean", "sugarcane", "chilli", "onion",
                    "potato", "groundnut", "gram", "pulses", "mustard", "bajra",
                    "jowar", "turmeric", "ginger", "banana", "mango"
                }:
                    # Normalize plurals
                    norm = "Tomato" if c.lower() == "tomatoes" else c
                    recognized_crops.append(norm)

            if recognized_crops:
                facts.append(("crop_details", "cultivated_crops", ", ".join(recognized_crops)))

        # 4. Soil Type (e.g. 'black cotton soil', 'red sandy loam', 'clay soil')
        soil_match = re.search(
            r"\b((?:medium\s+)?(?:black\s+cotton|deep\s+black|red\s+sandy|red\s+loamy|clay\s+loam|sandy\s+loam|alluvial|laterite|clay)\s+soil)\b",
            lower
        )
        if soil_match:
            facts.append(("farm_details", "soil_type", soil_match.group(1).title()))

        # 5. Irrigation Method (e.g. 'drip irrigation', 'sprinkler', 'borewell', 'canal', 'rainfed')
        irrig_match = re.search(
            r"\b((?:drip\s+irrigation|drip\s+line|sprinkler|borewell|canal\s+water|rainfed|flood\s+irrigation))\b",
            lower
        )
        if irrig_match:
            facts.append(("farm_details", "irrigation_type", irrig_match.group(1).title()))

        # 6. Farming Preference (Organic / Natural / Conventional)
        if "organic farming" in lower or "natural farming" in lower or "jeevamrutha" in lower or "zero budget" in lower:
            facts.append(("farming_preferences", "farming_system", "Organic / Natural Farming"))
        elif "chemical" in lower or "conventional farming" in lower:
            facts.append(("farming_preferences", "farming_system", "Conventional Farming"))

        return facts

    # ------------------------------------------------------------------------
    # D31: Activity-Aware Farm History Retrieval
    # ------------------------------------------------------------------------
    def get_recent_activity_events(
        self,
        user_id: str,
        limit: int = 10,
        crop_filter: Optional[str] = None
    ) -> List[Dict[str, Any]]:
        """
        Retrieves real completed farming activities (calendar completions,
        fertilizer/pesticide consumption, soil applications) for the authenticated farmer.
        Deduplicates calendar tasks and underlying inventory consumption records.
        """
        if not user_id:
            return []

        events: List[Dict[str, Any]] = []
        if SessionLocal:
            db: Session = SessionLocal()
            try:
                from app.database.models.inventory import ActivityEvent, FarmActivityTask, InventoryTransaction

                # Query completed tasks first (highest fidelity human descriptions)
                tasks_query = db.query(FarmActivityTask).filter(
                    FarmActivityTask.user_id == user_id,
                    FarmActivityTask.status == "COMPLETED"
                ).order_by(FarmActivityTask.completed_at.desc(), FarmActivityTask.scheduled_date.desc()).limit(limit)

                completed_tasks = tasks_query.all()
                handled_tx_ids = set()

                for t in completed_tasks:
                    if crop_filter and t.crop_type and crop_filter.lower() not in t.crop_type.lower():
                        continue
                    if t.consumption_transaction_id:
                        handled_tx_ids.add(t.consumption_transaction_id)

                    events.append({
                        "event_id": t.id,
                        "activity_type": t.activity_type or "FARM_TASK",
                        "title": t.title,
                        "crop": t.crop_type,
                        "plot": t.plot_name or t.field_id,
                        "material": t.item_name if hasattr(t, "item_name") else None,
                        "quantity": t.confirmed_quantity or t.planned_quantity,
                        "unit": t.unit,
                        "date": t.completed_at.strftime("%Y-%m-%d") if t.completed_at else t.scheduled_date.strftime("%Y-%m-%d"),
                        "source": "Farm Calendar",
                        "status": "COMPLETED"
                    })

                # Query direct consumption transactions not linked to calendar tasks
                txs_query = db.query(InventoryTransaction).filter(
                    InventoryTransaction.user_id == user_id,
                    InventoryTransaction.transaction_type == "CONSUMPTION"
                ).order_by(InventoryTransaction.created_at.desc()).limit(limit)

                for tx in txs_query.all():
                    if tx.id in handled_tx_ids:
                        continue  # Avoid double-counting calendar tasks that deducted inventory
                    if crop_filter and tx.related_crop and crop_filter.lower() not in tx.related_crop.lower():
                        continue

                    item_name = tx.item.name if tx.item else "Resource"
                    events.append({
                        "event_id": tx.id,
                        "activity_type": "STOCK_CONSUMED",
                        "title": tx.reason or f"Applied {abs(tx.quantity)} {tx.unit} of {item_name}",
                        "crop": tx.related_crop,
                        "plot": tx.related_plot_id,
                        "material": item_name,
                        "quantity": abs(float(tx.quantity)),
                        "unit": tx.unit,
                        "date": tx.created_at.strftime("%Y-%m-%d") if tx.created_at else "",
                        "source": "Smart Inventory",
                        "status": "COMPLETED"
                    })

                # Sort by date descending and clamp to limit
                events.sort(key=lambda x: x["date"], reverse=True)
                return events[:limit]
            except Exception as e:
                logger.error(f"Error fetching activity events for user '{user_id}': {e}")
            finally:
                db.close()

        # In-memory fallback
        from app.modules.inventory.inventory_service import inventory_service
        tasks = inventory_service.list_tasks(user_id=user_id, status="COMPLETED")
        for t in tasks:
            if crop_filter and t.crop_type and crop_filter.lower() not in t.crop_type.lower():
                continue
            events.append({
                "event_id": t.id,
                "activity_type": t.activity_type or "FARM_TASK",
                "title": t.title,
                "crop": t.crop_type,
                "plot": t.plot_name,
                "material": t.item_name,
                "quantity": t.confirmed_quantity or t.planned_quantity,
                "unit": t.unit,
                "date": t.scheduled_date.isoformat() if hasattr(t.scheduled_date, "isoformat") else str(t.scheduled_date),
                "source": "Farm Calendar",
                "status": "COMPLETED"
            })
        return events[:limit]

    # ------------------------------------------------------------------------
    # Memory Context Prompt Formatter
    # ------------------------------------------------------------------------
    def get_memory_context_prompt(self, user_id: str, prompt: Optional[str] = None) -> str:
        """
        Retrieves active memories for the farmer and real completed farm activity history,
        formatting them into a structured context block to be included in the assistant LLM prompt.
        """
        if not user_id:
            return ""

        mems = self.get_memories(user_id)
        activities = self.get_recent_activity_events(user_id, limit=6)

        if not mems and not activities:
            return ""

        lines = [
            "\nFARMER PROFILE & VERIFIED FARM MEMORY (Persisted from previous consultations):"
        ]

        if mems:
            lines.append("Profile Context:")
            for m in mems:
                key_clean = m.key.replace("_", " ").title()
                lines.append(f"- **{key_clean}**: {m.value}")

        if activities:
            lines.append("\nRECENT COMPLETED FARM ACTIVITIES (Real field operations & input applications):")
            for act in activities:
                mat_str = f" using {act['quantity']} {act['unit']} {act['material']}" if act.get('material') else ""
                crop_str = f" for {act['crop']}" if act.get('crop') else ""
                plot_str = f" on {act['plot']}" if act.get('plot') else ""
                lines.append(f"- [{act['date']}] {act['title']}{crop_str}{plot_str}{mat_str} (Source: {act['source']})")
            lines.append("Use these real completed activities when the farmer asks questions like 'When did I last spray?', 'What did I do last week?', or 'Should I apply fertilizer again?'.")

        lines.append(
            "\nNote: If a specific recommendation requires details not present above "
            "(e.g. current crop growth stage or soil-test NPK levels), "
            "kindly ask the farmer for those details rather than guessing."
        )

        return "\n".join(lines) + "\n"


# Singleton instance
memory_service = FarmerMemoryService()
