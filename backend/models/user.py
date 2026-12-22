"""
User SQLAlchemy model
"""

import uuid
from datetime import datetime
from sqlalchemy import Column, String, DateTime, Text, JSON, Integer, Float, ForeignKey
from sqlalchemy.orm import relationship
from core.database import Base


class User(Base):
    __tablename__ = "users"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    email = Column(String, unique=True, index=True, nullable=False)
    password_hash = Column(String, nullable=False)
    name = Column(String, nullable=False)
    skill_level = Column(String, default="intermediate")  # beginner | intermediate | advanced
    interests = Column(JSON, default=list)  # list of domain strings
    publication_profile = relationship("PublicationProfile", uselist=False, cascade="all, delete-orphan")
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    # Encrypted LLM API keys stored as JSON
    # Format: {"openai": "encrypted...", "anthropic": "encrypted...", etc.}
    llm_api_keys = Column(JSON, default=dict)

    # LLM preferences
    preferred_provider = Column(String, default="ollama")
    preferred_model = Column(String, default="llama3.2")
    ollama_base_url = Column(String, default="http://localhost:11434")

    # Encrypted Zotero API key
    zotero_key_encrypted = Column(String, nullable=True)
    zotero_user_id = Column(String, nullable=True)

    # Usage tracking (cumulative)
    total_prompt_tokens = Column(Integer, default=0)
    total_completion_tokens = Column(Integer, default=0)
    total_cost_usd = Column(Float, default=0.0)

    def __repr__(self):
        return f"<User id={self.id} email={self.email}>"


class PublicationProfile(Base):
    __tablename__ = "publication_profiles"

    user_id = Column(String, ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    institution = Column(String(200), nullable=False, default="")
    department = Column(String(200), nullable=False, default="")
    publication_email = Column(String(254), nullable=False, default="")
    location = Column(String(150), nullable=False, default="")
