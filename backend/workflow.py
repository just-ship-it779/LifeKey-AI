"""
LifeKey AI — LangGraph workflow graph definition.

The document-processing pipeline is modelled as a StateGraph with six
main nodes connected by conditional edges.

Workflow:
  START
    └─ extract          (text / OCR)
         └─ upload_storage
              └─ gemini_analyse
                   └─ verify
                        └─ organise
                             ├─ [error] ─→ error_handler ─→ END
                             └─ [ok]    ─→ END          (awaits user approval)

After the user approves from the frontend, the caller invokes
run_save_subgraph() which runs only the node_save node.

Usage:
    workflow = build_workflow()
    result = workflow.invoke(initial_state)
"""
from __future__ import annotations

import logging
from typing import Literal

from langgraph.graph import StateGraph, END

from agent_state import AgentState
from agent_nodes import (
    node_extract,
    node_upload_to_storage,
    node_gemini_analyse,
    node_verify,
    node_organise,
    node_save,
    node_error_handler,
)

logger = logging.getLogger(__name__)


# ─── Conditional edge functions ───────────────────────────────────────────────

def route_after_extract(state: AgentState) -> Literal["upload_storage", "error_handler"]:
    """If extraction produced no text at all and had errors, halt."""
    if state.get("error") and not state.get("extracted_text"):
        return "error_handler"
    return "upload_storage"


def route_after_organise(state: AgentState) -> Literal["save", "end_pending_approval"]:
    """
    If the record requires user approval (low confidence / conflicts),
    stop here and return state to the caller without saving.
    The caller will re-invoke node_save after the user approves.
    """
    if state.get("requires_user_approval", False):
        return "end_pending_approval"
    return "save"


# ─── Build the graph ──────────────────────────────────────────────────────────

def build_workflow() -> StateGraph:
    """
    Compile and return the LifeKey document processing StateGraph.
    """
    graph = StateGraph(AgentState)

    # ── Add nodes ─────────────────────────────────────────────────────────────
    graph.add_node("extract",         node_extract)
    graph.add_node("upload_storage",  node_upload_to_storage)
    graph.add_node("gemini_analyse",  node_gemini_analyse)
    graph.add_node("verify",          node_verify)
    graph.add_node("organise",        node_organise)
    graph.add_node("save",            node_save)
    graph.add_node("error_handler",   node_error_handler)

    # ── Set entry point ───────────────────────────────────────────────────────
    graph.set_entry_point("extract")

    # ── Edges ─────────────────────────────────────────────────────────────────
    graph.add_conditional_edges(
        "extract",
        route_after_extract,
        {
            "upload_storage": "upload_storage",
            "error_handler": "error_handler",
        },
    )
    graph.add_edge("upload_storage", "gemini_analyse")
    graph.add_edge("gemini_analyse", "verify")
    graph.add_edge("verify",         "organise")

    graph.add_conditional_edges(
        "organise",
        route_after_organise,
        {
            "save":                  "save",
            "end_pending_approval":  END,
        },
    )

    graph.add_edge("save",          END)
    graph.add_edge("error_handler", END)

    return graph.compile()


# ─── Convenience runner ───────────────────────────────────────────────────────

def run_document_workflow(initial_state: AgentState) -> AgentState:
    """
    Run the full document-processing workflow and return the final state.
    """
    workflow = build_workflow()
    final_state: AgentState = workflow.invoke(initial_state)   # type: ignore[arg-type]
    return final_state


def run_save_node(state: AgentState) -> AgentState:
    """
    Run only the save node (called after the user approves from the frontend).
    """
    save_result = node_save(state)
    merged = {**state, **save_result}
    merged["activity_log"] = (
        list(state.get("activity_log", []))
        + list(save_result.get("activity_log", []))
    )
    return merged  # type: ignore[return-value]
