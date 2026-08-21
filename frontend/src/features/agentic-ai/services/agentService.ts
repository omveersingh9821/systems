import axios from 'axios';
import type {AgentState,AgentToolDefinition} from '../types/agent';
const BASE='http://localhost:8000/api/v1/agents';
export const agentService={
 run:async(question:string,maxIterations=5):Promise<AgentState>=>(await axios.post(`${BASE}/runs`,{question,max_iterations:maxIterations})).data,
 tools:async():Promise<AgentToolDefinition[]>=>(await axios.get(`${BASE}/tools`)).data,
 health:async():Promise<{status:string;tools:AgentToolDefinition[]}>=>(await axios.get(`${BASE}/tools/health`)).data,
};
