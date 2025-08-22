import { useState } from 'react'
import { api, ApiError } from '../api'
import '../components.css'

interface AddPatientProps {
  onCancel: () => void
  onPatientCreated: (patientId: string) => void
}

export default function AddPatient({ onCancel, onPatientCreated }: AddPatientProps) {
  const [name, setName] = useState('')
  const [dateOfBirth, setDateOfBirth] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    
    if (!name.trim()) {
      setError('Name is required')
      return
    }
    
    if (!dateOfBirth) {
      setError('Date of birth is required')
      return
    }
    
    setIsSaving(true)
    setError(null)
    
    try {
      const newPatient = await api.createUser({
        name: name.trim(),
        date_of_birth: dateOfBirth
      })
      
      console.log('Created patient:', newPatient)
      console.log('Patient ID:', newPatient._id)
      
      // Validate we have an ID before navigating
      if (!newPatient._id) {
        throw new Error('Patient was created but no ID was returned')
      }
      
      // Navigate to the patient detail page
      onPatientCreated(newPatient._id)
    } catch (err) {
      console.error('Error creating patient:', err)
      if (err instanceof ApiError) {
        setError(`Failed to create patient: ${err.message}`)
      } else {
        setError('Failed to create patient. Please try again.')
      }
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div className="form-container">
      <button
        onClick={onCancel}
        className="btn btn-secondary btn-back"
      >
        ← Back to Patient List
      </button>

      <h1>Add New Patient</h1>

      {error && (
        <div className="alert alert-error">
          {error}
        </div>
      )}

      <form onSubmit={handleSave}>
        <div className="form-group">
          <label
            htmlFor="name"
            className="form-label"
          >
            Patient Name *
          </label>
          <input
            type="text"
            id="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Enter patient's full name"
            className="form-input"
            disabled={isSaving}
          />
        </div>

        <div className="form-group-large">
          <label
            htmlFor="dateOfBirth"
            className="form-label"
          >
            Date of Birth *
          </label>
          <input
            type="date"
            id="dateOfBirth"
            value={dateOfBirth}
            onChange={(e) => setDateOfBirth(e.target.value)}
            className="form-input"
            disabled={isSaving}
          />
        </div>

        <div className="action-buttons">
          <button
            type="submit"
            disabled={isSaving}
            className={`btn btn-large ${isSaving ? 'btn-secondary' : 'btn-success'}`}
          >
            {isSaving ? 'Saving...' : 'Save Patient'}
          </button>
          
          <button
            type="button"
            onClick={onCancel}
            disabled={isSaving}
            className="btn btn-large btn-secondary"
          >
            Cancel
          </button>
        </div>
      </form>
    </div>
  )
}