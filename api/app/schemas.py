"""Pydantic response models (for OpenAPI docs and simple endpoints).

The large ``/predict`` response is returned as a free-form dict for flexibility.
"""
from __future__ import annotations

from typing import Optional

from pydantic import BaseModel


class HealthOut(BaseModel):
    """Service health and model status."""

    status: str
    model_loaded: bool
    model_input_shape: Optional[list] = None
    classes: dict


class HistoryItem(BaseModel):
    """Summary row for one stored analysis (dashboard list)."""

    id: int
    created_at: str
    filename: str
    verdict: str
    verdict_class: int
    n_segments: int
    pct_inter: float
    pct_pre: float
    pct_ictal: float
    preictal_risk: float
    has_ground_truth: int
