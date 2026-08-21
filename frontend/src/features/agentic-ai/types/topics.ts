import type {ComponentType} from 'react';
export type TopicVisual='core'|'workflow'|'architecture'|'tool'|'validation'|'registry'|'state'|'messages'|'loop'|'parallel'|'trace'|'errors'|'safety';
export interface AgentTopic{key:string;group:string;order:number;title:string;description:string;why:string;example:string;terms:string[];takeaway:string;visual:TopicVisual;component?:ComponentType}
