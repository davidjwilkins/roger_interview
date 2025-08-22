import { useParams, useNavigate } from 'react-router-dom'
import PatientDetail from '../components/PatientDetail'
import '../components.css'

type TabType = 'summary' | 'medical-history' | 'visit-transcript'

export default function PatientDetailPage() {
  const navigate = useNavigate()
  const { patientId, tab, transcriptIndex } = useParams<{
    patientId: string
    tab?: string
    transcriptIndex?: string
  }>()

  const handleBack = () => {
    navigate('/')
  }

  if (!patientId) {
    return (
      <div className="page-container">
        <h1>Patient Management System</h1>
        <p>Invalid patient ID.</p>
        <button
          onClick={handleBack}
          className="btn btn-primary"
        >
          Back to Patient List
        </button>
      </div>
    )
  }

  // Determine initial tab from URL
  const initialTab: TabType = (tab as TabType) || 'summary'
  
  // Determine initial transcript index from URL
  const initialTranscriptIndex = transcriptIndex ? parseInt(transcriptIndex, 10) : 0

  return (
    <PatientDetail 
      patientId={patientId}
      onBack={handleBack}
      initialTab={initialTab}
      initialTranscriptIndex={initialTranscriptIndex}
    />
  )
}