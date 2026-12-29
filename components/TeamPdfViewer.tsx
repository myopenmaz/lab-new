import ProtectedPdfViewer from './ProtectedPdfViewer';

export default function TeamPdfViewer({resourceId,title}:{resourceId:string;title:string}){
  return <ProtectedPdfViewer resourceId={resourceId} title={title} sourceUrl={`/api/team/resources/${resourceId}/pdf`}/>;
}
