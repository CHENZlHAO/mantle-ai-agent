"""Agent-to-Agent (A2A) economy module.

Enables agents to:
- Discover other agents and their services
- Pay for services via on-chain MNT transfers
- Receive payments for providing data/analysis
"""
from .data_provider import DataProviderAgent
from .payment import AgentPaymentService, AGENT_SERVICES

__all__ = ["DataProviderAgent", "AgentPaymentService", "AGENT_SERVICES"]
