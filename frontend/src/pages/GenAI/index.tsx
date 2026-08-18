import { useLocation, Navigate } from 'react-router-dom';
import ChatTab from './components/ChatTab';
import KnowledgeBaseTab from './components/KnowledgeBaseTab';
import Docs from './components/Docs';
import RagVisualizer from './components/RagVisualizer';
import DocumentDetailsPage from './KnowledgeBase/DocumentDetailsPage';

export default function GenAIPage() {
  const location = useLocation();
  const sub = location.pathname.split('/')[2]; // '' | 'knowledge-base' | 'docs'
  const documentId = location.pathname.split('/')[3];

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
