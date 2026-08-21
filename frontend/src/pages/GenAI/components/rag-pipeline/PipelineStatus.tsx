import { AlertTriangle,CheckCircle2,Clock3,Loader2 } from 'lucide-react';
import type { PipelineStatus as Status } from '../../../../services/genaiApi';
type Spec={icon:typeof Clock3;className:string;label:string};
export default function PipelineStatus({status}:{status:Status}) {const spec:Spec={PENDING:{icon:Clock3,className:'text-gray-500',label:'Pending'},RUNNING:{icon:Loader2,className:'text-amber-400 animate-spin',label:'Running'},SUCCESS:{icon:CheckCircle2,className:'text-emerald-400',label:'Success'},FAILED:{icon:AlertTriangle,className:'text-rose-400',label:'Failed'}}[status];const Icon=spec.icon;return <span className={`flex items-center gap-1 text-[10px] font-medium ${spec.className}`}><Icon size={12}/>{spec.label}</span>}
