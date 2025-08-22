import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import PatientSearch from '../components/PatientSearch'
import { api, ApiError } from '../api'
import type { User } from '../api'
import '../components.css'

export default function PatientListPage() {
  const navigate = useNavigate()
  const [patients, setPatients] = useState<User[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    loadPatients()
  }, [])

  const loadPatients = async () => {
    setIsLoading(true)
    setError(null)
    
    try {
      const users = await api.getUsers()
      setPatients(users)
    } catch (err) {
      console.error('Error loading patients:', err)
      if (err instanceof ApiError) {
        setError(`Failed to load patients: ${err.message}`)
      } else {
        setError('Failed to load patients. Please try again.')
      }
    } finally {
      setIsLoading(false)
    }
  }

  const handleViewPatient = (patientId: string) => {
    navigate(`/patients/${patientId}`)
  }

  const handleAddPatient = () => {
    navigate('/add-patient')
  }

  if (isLoading) {
    return (
      <div className="page-container-center">
        <h1>Patient Management System</h1>
        <p>Loading patients...</p>
      </div>
    )
  }

  if (error) {
    return (
      <div className="page-container">
        <h1>Patient Management System</h1>
        <div className="alert alert-error">
          {error}
        </div>
        <button
          onClick={loadPatients}
          className="btn btn-primary"
        >
          Try Again
        </button>
      </div>
    )
  }

  return (
    <div className="page-container">
      <h1>Patient Management System</h1>
      <PatientSearch 
        patients={patients} 
        onViewPatient={handleViewPatient}
        onAddPatient={handleAddPatient}
      />
    </div>
  )
}