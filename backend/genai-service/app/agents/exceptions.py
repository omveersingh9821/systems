class AgentError(Exception):
    public_message = "The agent could not complete this request."


class AgentLimitReached(AgentError):
    public_message = "The agent reached its configured iteration limit."


class AgentToolError(AgentError):
    public_message = "An agent tool could not complete its operation."
