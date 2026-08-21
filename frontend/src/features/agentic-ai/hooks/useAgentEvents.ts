import {useMemo} from 'react';import type {AgentState} from '../types/agent';
export function useAgentEvents(state:AgentState|undefined){return useMemo(()=>state?.events??[],[state]);}
