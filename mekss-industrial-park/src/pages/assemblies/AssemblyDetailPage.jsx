import { useNavigate, useParams } from 'react-router-dom';
import { Button } from '@heroui/react';
import { ArrowRight } from 'lucide-react';
import { AssemblyDetailView } from './AssemblyDetailView';

const AssemblyDetailPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  return (
    <div className="flex flex-col gap-4 animate-fade-in">
      <div className="page-toolbar">
        <Button variant="tertiary" size="sm" onPress={() => navigate('/assemblies')}><ArrowRight className="h-4 w-4" /> فهرست مجامع</Button>
      </div>
      <AssemblyDetailView assemblyId={id} onHall={() => window.open(`/assemblies/${id}/hall`, '_blank', 'noopener')} />
    </div>
  );
};

export default AssemblyDetailPage;
