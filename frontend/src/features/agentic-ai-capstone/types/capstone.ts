export type CapstoneStatus='implemented'|'current'|'planned';
export interface CapstoneTopic{key:string;title:string;description:string;status:CapstoneStatus;doc?:string}
export interface CapstonePhase{key:string;number:number;title:string;description:string;status:CapstoneStatus;progress:number;topics:CapstoneTopic[]}
export interface ArchitectureNode{key:string;label:string;detail:string;status:CapstoneStatus}
