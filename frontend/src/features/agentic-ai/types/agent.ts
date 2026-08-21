export type AgentStatus='PENDING'|'RUNNING'|'COMPLETED'|'FAILED'|'MAX_ITERATIONS';
export type EventStatus='STARTED'|'COMPLETED'|'FAILED';
export interface AgentMessage{role:'system'|'user'|'assistant'|'tool';content:string;tool_call_id?:string|null;name?:string|null;tool_calls?:Record<string,unknown>[]|null}
export interface AgentToolCall{id:string;tool_name:string;arguments:Record<string,unknown>;status:EventStatus;started_at:string;completed_at?:string|null;duration_ms?:number|null;result_summary?:string|null;error?:string|null}
export interface AgentExecutionEvent{id:string;request_id:string;step_number:number;iteration:number;type:string;status:EventStatus;timestamp:string;duration_ms?:number|null;metadata:Record<string,unknown>}
export interface AgentState{request_id:string;conversation_id?:string|null;status:AgentStatus;current_iteration:number;max_iterations:number;messages:AgentMessage[];tool_calls:AgentToolCall[];events:AgentExecutionEvent[];answer?:string|null;model?:string|null;termination_reason?:string|null}
export interface AgentToolDefinition{name:string;description:string;input_schema:Record<string,unknown>;status?:string;health?:string;execution_mode?:string;permission?:string;provider?:string;tags?:string[];owner_name?:string}
