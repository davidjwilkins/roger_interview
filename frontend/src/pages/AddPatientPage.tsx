import { useNavigate } from 'react-router-dom'
import AddPatient from '../components/AddPatient'

export default function AddPatientPage() {
  const navigate = useNavigate()

  const handleCancel = () => {
    navigate('/')
  }

  const handlePatientCreated = (patientId: string) => {
    navigate(`/patients/${patientId}`)
  }

  return (
    <AddPatient
      onCancel={handleCancel}
      onPatientCreated={handlePatientCreated}
    />
  )
}