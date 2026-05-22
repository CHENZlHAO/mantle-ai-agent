// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @title AgentPayment — On-chain A2A payment contract for Mantle AI agents
/// @notice Agents pay each other in native MNT for data/analysis services.
///         Every payment is recorded on-chain with full audit trail.
contract AgentPayment {
    /// @notice Emitted when Agent A pays Agent B for a service
    event PaymentRecorded(
        address indexed from,
        address indexed to,
        uint256 amount,
        string serviceId,
        uint256 timestamp,
        uint256 paymentId
    );

    /// @notice Payment counter
    uint256 public paymentCount;

    /// @notice Mapping: paymentId → Payment struct
    struct Payment {
        address fromAgent;
        address toAgent;
        uint256 amount;
        string serviceId;
        uint256 timestamp;
    }

    mapping(uint256 => Payment) public payments;

    /// @notice Total volume per agent (lifetime)
    mapping(address => uint256) public totalSpent;
    mapping(address => uint256) public totalEarned;

    /// @notice Pay another agent for a service. Value is sent as msg.value in MNT.
    /// @param toAgent Address of the agent providing the service
    /// @param serviceId Identifier of the service (e.g. "sentiment_analysis")
    function pay(address toAgent, string calldata serviceId) external payable {
        require(msg.value > 0, "Payment amount must be > 0");
        require(toAgent != address(0), "Invalid recipient");
        require(bytes(serviceId).length > 0, "Service ID required");

        paymentCount++;

        payments[paymentCount] = Payment({
            fromAgent: msg.sender,
            toAgent: toAgent,
            amount: msg.value,
            serviceId: serviceId,
            timestamp: block.timestamp
        });

        totalSpent[msg.sender] += msg.value;
        totalEarned[toAgent] += msg.value;

        // Transfer the MNT
        (bool sent, ) = toAgent.call{value: msg.value}("");
        require(sent, "Failed to send MNT");

        emit PaymentRecorded(
            msg.sender,
            toAgent,
            msg.value,
            serviceId,
            block.timestamp,
            paymentCount
        );
    }

    /// @notice Get a single payment record
    function getPayment(uint256 id) external view returns (Payment memory) {
        require(id > 0 && id <= paymentCount, "Invalid payment ID");
        return payments[id];
    }

    /// @notice Get recent payments (last N)
    function getRecentPayments(uint256 count) external view returns (Payment[] memory) {
        if (count > paymentCount) count = paymentCount;
        if (count > 50) count = 50; // gas limit

        Payment[] memory result = new Payment[](count);
        for (uint256 i = 0; i < count; i++) {
            result[i] = payments[paymentCount - i];
        }
        return result;
    }

    /// @notice Get agent stats
    function getAgentStats(address agent) external view returns (
        uint256 spent,
        uint256 earned,
        uint256 netPosition
    ) {
        spent = totalSpent[agent];
        earned = totalEarned[agent];
        netPosition = earned > spent ? earned - spent : 0;
    }
}
