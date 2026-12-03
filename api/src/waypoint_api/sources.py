"""The ingested source documents, with their editions and dates."""

from datetime import date
from typing import Literal

import psycopg
from psycopg.rows import class_row
from pydantic import BaseModel

DOCUMENTS = """
    SELECT id, title, publisher, tp_number, edition, published, retrieved_on,
           jurisdiction, url
    FROM document
    ORDER BY jurisdiction = 'non-CA', title
"""


class Source(BaseModel):
    """One document in the knowledge base."""

    id: str
    title: str
    publisher: str
    tp_number: str | None
    edition: str
    published: str
    retrieved_on: date
    jurisdiction: Literal["CA", "non-CA"]
    url: str


def load(conn: psycopg.Connection) -> list[Source]:
    """Every document, Canadian first, each group alphabetical by title."""
    with conn.cursor(row_factory=class_row(Source)) as cur:
        return cur.execute(DOCUMENTS).fetchall()
