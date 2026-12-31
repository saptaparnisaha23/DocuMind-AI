"""
Deterministic AST-Based Mathematical Expression Evaluator & Consistency Verifier.

Safely evaluates arithmetic and scientific expressions without Python eval(),
allowing DocuMind-AI to verify calculations programmatically rather than relying
solely on LLM arithmetic.
"""
from __future__ import annotations

import ast
import math
import operator
import re

_BINARY_OPS = {
    ast.Add: operator.add,
    ast.Sub: operator.sub,
    ast.Mult: operator.mul,
    ast.Div: operator.truediv,
    ast.FloorDiv: operator.floordiv,
    ast.Mod: operator.mod,
    ast.Pow: operator.pow,
}

_UNARY_OPS = {
    ast.UAdd: operator.pos,
    ast.USub: operator.neg,
}

_SAFE_FUNCS = {
    "sqrt": math.sqrt,
    "exp": math.exp,
    "log": math.log,
    "ln": math.log,
    "log10": math.log10,
    "abs": abs,
    "round": round,
}

_SAFE_CONSTS = {
    "pi": math.pi,
    "e": math.e,
}


def _eval_node(node: ast.AST) -> float:
    if isinstance(node, ast.Expression):
        return _eval_node(node.body)
    if isinstance(node, ast.Constant) and isinstance(node.value, (int, float)):
        return float(node.value)
    if isinstance(node, ast.Name):
        key = node.id.lower()
        if key in _SAFE_CONSTS:
            return _SAFE_CONSTS[key]
        raise ValueError(f"Unsupported identifier: {node.id}")
    if isinstance(node, ast.BinOp) and type(node.op) in _BINARY_OPS:
        left = _eval_node(node.left)
        right = _eval_node(node.right)
        if isinstance(node.op, ast.Pow) and abs(right) > 1000:
            raise ValueError("Exponent too large")
        return float(_BINARY_OPS[type(node.op)](left, right))
    if isinstance(node, ast.UnaryOp) and type(node.op) in _UNARY_OPS:
        return float(_UNARY_OPS[type(node.op)](_eval_node(node.operand)))
    if isinstance(node, ast.Call) and isinstance(node.func, ast.Name):
        fname = node.func.id.lower()
        if fname in _SAFE_FUNCS and not node.keywords:
            args = [_eval_node(a) for a in node.args]
            return float(_SAFE_FUNCS[fname](*args))
        raise ValueError(f"Unsupported function: {node.func.id}")
    raise ValueError(f"Unsupported expression node: {type(node).__name__}")


def _normalize_expr(expr: str) -> str:
    s = (expr or "").strip()
    s = s.replace("×", "*").replace("÷", "/").replace("−", "-").replace("^", "**")
    s = re.sub(r"\be\*\*([+-]?\d+(?:\.\d+)?|\([^)]+\))", r"exp(\1)", s)
    s = re.sub(r"(\d)\s*\(", r"\1*(", s)
    s = re.sub(r"\)\s*(\d)", r")*\1", s)
    return s


def safe_eval_math(expr: str) -> float | None:
    """Safely evaluate a mathematical expression string using Python's AST."""
    normalized = _normalize_expr(expr)
    if not normalized or len(normalized) > 200:
        return None
    try:
        tree = ast.parse(normalized, mode="eval")
        val = _eval_node(tree)
        if math.isnan(val) or math.isinf(val):
            return None
        return val
    except Exception:
        return None
