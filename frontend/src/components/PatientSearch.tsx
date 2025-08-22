import { useState, useMemo } from 'react'
import type { User } from '../api'
import '../components.css'

interface PatientSearchProps {
  patients: User[]
  onViewPatient: (patientId: string) => void
  onAddPatient: () => void
}

export default function PatientSearch({ patients, onViewPatient, onAddPatient }: PatientSearchProps) {
  const [searchTerm, setSearchTerm] = useState('')

  const filteredPatients = useMemo(() => {
    return patients.filter(patient =>
      patient.name.toLowerCase().includes(searchTerm.toLowerCase())
    )
  }, [patients, searchTerm])

  const handleViewPatient = (patientId: string) => {
    onViewPatient(patientId)
  }

  return (
    <div>
      <div className="search-controls">
        <input
          type="text"
          placeholder="Search patients by name..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="search-input"
        />
        <button
          onClick={onAddPatient}
          className="btn btn-success btn-large"
        >
          + Add Patient
        </button>
      </div>

      <table className="table">
        <thead>
          <tr className="table-header">
            <th className="table-header-cell">
              Name
            </th>
            <th className="table-header-cell">
              Date of Birth
            </th>
            <th className="table-header-cell">
              Actions
            </th>
          </tr>
        </thead>
        <tbody>
          {filteredPatients.map(patient => (
            <tr key={patient._id}>
              <td className="table-cell">
                {patient.name}
              </td>
              <td className="table-cell">
                {patient.date_of_birth}
              </td>
              <td className="table-cell">
                <button
                  onClick={() => handleViewPatient(patient._id)}
                  className="btn btn-primary btn-small"
                >
                  View
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {filteredPatients.length === 0 && (
        <p className="no-results">
          No patients found matching "{searchTerm}"
        </p>
      )}
    </div>
  )
}