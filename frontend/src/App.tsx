import { Routes, Route } from 'react-router-dom'
import PatientListPage from './pages/PatientListPage'
import AddPatientPage from './pages/AddPatientPage'
import PatientDetailPage from './pages/PatientDetailPage'
import './App.css'

function App() {
  return (
    <Routes>
      <Route path="/" element={<PatientListPage />} />
      <Route path="/add-patient" element={<AddPatientPage />} />
      <Route path="/patients/:patientId" element={<PatientDetailPage />} />
      <Route path="/patients/:patientId/:tab" element={<PatientDetailPage />} />
      <Route path="/patients/:patientId/transcripts/:transcriptIndex" element={<PatientDetailPage />} />
    </Routes>
  )
}

export default App
