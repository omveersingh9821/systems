import { useLocation, Navigate } from 'react-router-dom';
import ChatTab from './components/ChatTab';
import KnowledgeBaseTab from './components/KnowledgeBaseTab';
import Docs from './components/Docs';
import RagVisualizer from './components/RagVisualizer';
import DocumentDetailsPage from './KnowledgeBase/DocumentDetailsPage';
import RagPipelinePage from './RagPipelinePage';
import AgenticAILearningPage from '../../features/agentic-ai/pages/AgenticAILearningPage';
import AgenticAICapstonePage from '../../features/agentic-ai-capstone/pages/AgenticAICapstonePage';
import WorkflowCompilerPanel from '../../features/agentic-ai-capstone/components/WorkflowCompilerPanel';
import { usePermissions } from '../../contexts/PermissionContext';

export default function GenAIPage() {
  const location = useLocation();
  const {can,loading:permissionsLoading}=usePermissions();
  const sub = location.pathname.split('/')[2]; // '' | 'knowledge-base' | 'docs'
  const documentId = location.pathname.split('/')[3];
  if (sub === 'rag' && documentId === 'pipeline') return <RagPipelinePage />;
  if (sub === 'agentic-ai') {
    if (permissionsLoading) return <div className="p-6 text-xs text-gray-500">Checking permission…</div>;
    if (!can('genai:agents:use')) return <Navigate to="/genai/chat" replace/>;
    return <AgenticAILearningPage />;
  }
  if (sub === 'agentic-ai-studio') {
    if (permissionsLoading) return <div className="p-6 text-xs text-gray-500">Checking permission…</div>;
    if (!can('genai:agents:use')) return <Navigate to="/genai/chat" replace/>;
    return <AgenticAICapstonePage />;
  }
  if (sub === 'workflows') return <div className="flex-1 overflow-y-auto p-6 h-full"><WorkflowCompilerPanel /></div>;

  if (sub === 'knowledge-base') {
    if (documentId) return <DocumentDetailsPage documentId={documentId} />;
    return (
      <div className="flex flex-col h-full overflow-hidden">
        <KnowledgeBaseTab />
      </div>
    );
  }

  if (sub === 'docs') {
    return (
      <div className="flex-1 overflow-y-auto p-6 h-full">
        <Docs />
      </div>
    );
  }

  if (sub === 'visualizer') {
    return (
      <div className="flex-1 overflow-y-auto p-6 h-full">
        <RagVisualizer />
      </div>
    );
  }

  // /genai or /genai/chat → Chat (default view)
  return (
    <div className="flex flex-col h-full overflow-hidden">
      <ChatTab />
    </div>
  );
}
