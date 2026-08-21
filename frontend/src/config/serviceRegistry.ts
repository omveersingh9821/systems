export interface HealthService{id:string;label:string;url:string}
/** Single registry for platform services. Adding an entry automatically adds it to Service Health. */
export const platformServices={
 auth:{id:'auth-service',label:'Auth Service',url:'http://localhost:3003/health'},
 dropbox:{id:'dropbox-service',label:'Dropbox Service',url:'http://localhost:3002/health'},
 genai:{id:'genai-service',label:'GenAI Service',url:'http://localhost:8000/api/v1/health'},
} satisfies Record<string,HealthService>;
export function getHealthServices():HealthService[]{return Object.values(platformServices)}
