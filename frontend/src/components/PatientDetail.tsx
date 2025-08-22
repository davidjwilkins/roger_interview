import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, ApiError } from '../api'
import type { PatientData, Transcript, VersionConflictDetail } from '../api'
import '../components.css'

interface PatientDetailProps {
  patientId: string
  onBack: () => void
  initialTab?: TabType
  initialTranscriptIndex?: number
}

type TabType = 'summary' | 'medical-history' | 'visit-transcript'

export default function PatientDetail({ 
  patientId, 
  onBack, 
  initialTab = 'summary', 
  initialTranscriptIndex = 0 
}: PatientDetailProps) {
  const navigate = useNavigate()
  const [patientData, setPatientData] = useState<PatientData | null>(null)
  const [medicalHistory, setMedicalHistory] = useState('')
  const [medicalHistoryVersion, setMedicalHistoryVersion] = useState(1)
  const [lastVisitTranscript, setLastVisitTranscript] = useState('')
  const [transcriptVersion, setTranscriptVersion] = useState(1)
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [aiSummary, setAiSummary] = useState('')
  const [activeTab, setActiveTab] = useState<TabType>(initialTab)
  const [error, setError] = useState<string | null>(null)
  const [medicalHistoryFetched, setMedicalHistoryFetched] = useState(false)
  const [isLoadingMedicalHistory, setIsLoadingMedicalHistory] = useState(false)
  
  // Transcript navigation state
  const [transcripts, setTranscripts] = useState<Transcript[]>([])
  const [currentTranscriptIndex, setCurrentTranscriptIndex] = useState(initialTranscriptIndex)
  const [transcriptsFetched, setTranscriptsFetched] = useState(false)
  const [isLoadingTranscript, setIsLoadingTranscript] = useState(false)
  const [hasMoreTranscripts, setHasMoreTranscripts] = useState(true)
  
  // Version conflict state
  const [versionConflict, setVersionConflict] = useState<VersionConflictDetail | null>(null)
  const [conflictResolution, setConflictResolution] = useState<'current' | 'proposed' | 'merge' | null>(null)
  const [editableProposedContent, setEditableProposedContent] = useState<string>('')

  useEffect(() => {
    loadPatientData()
  }, [patientId])

  // Effect to fetch initial tab content based on URL/props
  useEffect(() => {
    if (!patientData) return

    // Fetch medical history if we're starting on medical history tab
    if (activeTab === 'medical-history' && !medicalHistoryFetched) {
      fetchMedicalHistory()
    }

    // Fetch transcripts if we're starting on visit transcript tab
    if (activeTab === 'visit-transcript' && !transcriptsFetched) {
      fetchLatestTranscript()
    }
  }, [patientData, activeTab]) // Run when patient data loads or active tab changes

  // Effect to navigate to specific transcript index after transcripts are fetched
  useEffect(() => {
    if (transcripts.length > 0 && currentTranscriptIndex > 0 && currentTranscriptIndex < transcripts.length) {
      // We're trying to navigate to a specific transcript that we already have
      setLastVisitTranscript(transcripts[currentTranscriptIndex].content)
      setTranscriptVersion(transcripts[currentTranscriptIndex].version)
    } else if (transcripts.length > 0 && currentTranscriptIndex >= transcripts.length) {
      // We need to fetch more transcripts to reach the desired index
      fetchTranscriptsToIndex(currentTranscriptIndex)
    }
  }, [transcripts, currentTranscriptIndex])

  const loadPatientData = async () => {
    setIsLoading(true)
    setError(null)
    
    try {
      const data = await api.getPatientData(patientId)
      setPatientData(data)
      
      // Set medical history
      if (data.medicalHistory) {
        setMedicalHistory(data.medicalHistory.content)
        setMedicalHistoryVersion(data.medicalHistory.version)
        setMedicalHistoryFetched(true)
      } else {
        setMedicalHistory('')
        setMedicalHistoryVersion(1)
        setMedicalHistoryFetched(false)
      }
      
      // Set latest transcript
      if (data.latestTranscript) {
        setLastVisitTranscript(data.latestTranscript.content)
        setTranscriptVersion(data.latestTranscript.version)
      } else {
        setLastVisitTranscript('')
        setTranscriptVersion(1)
      }
      
      // Set AI summary from recent_transcript_summary or default message
      const summary = data.user.recent_transcript_summary || "This is an initial patient consult."
      setAiSummary(summary)
      
    } catch (err) {
      console.error('Error loading patient data:', err)
      if (err instanceof ApiError) {
        setError(`Failed to load patient data: ${err.message}`)
      } else {
        setError('Failed to load patient data. Please try again.')
      }
    } finally {
      setIsLoading(false)
    }
  }

  const fetchMedicalHistory = async () => {
    if (!patientData || medicalHistoryFetched || isLoadingMedicalHistory) return
    
    setIsLoadingMedicalHistory(true)
    try {
      const medicalHistoryData = await api.getMedicalHistory(patientData.user._id)
      if (medicalHistoryData) {
        setMedicalHistory(medicalHistoryData.content)
        setMedicalHistoryVersion(medicalHistoryData.version)
        // Update patientData to include the fetched medical history
        setPatientData(prev => prev ? {
          ...prev,
          medicalHistory: medicalHistoryData
        } : null)
      }
      setMedicalHistoryFetched(true)
    } catch (err) {
      console.error('Error fetching medical history:', err)
      // Don't show error for medical history fetch - just keep empty state
    } finally {
      setIsLoadingMedicalHistory(false)
    }
  }

  const fetchLatestTranscript = async () => {
    if (!patientData || transcriptsFetched || isLoadingTranscript) return
    
    setIsLoadingTranscript(true)
    try {
      // Fetch the 2 most recent transcripts
      const latestTranscripts = await api.getLatestTranscripts(patientData.user._id, 2)
      if (latestTranscripts.length > 0) {
        setTranscripts(latestTranscripts)
        setLastVisitTranscript(latestTranscripts[0].content)
        setTranscriptVersion(latestTranscripts[0].version)
        setCurrentTranscriptIndex(0)
        
        // If we got less than 2 transcripts, we might be at the end
        setHasMoreTranscripts(latestTranscripts.length === 2)
      } else {
        setHasMoreTranscripts(false)
      }
      setTranscriptsFetched(true)
    } catch (err) {
      console.error('Error fetching latest transcripts:', err)
    } finally {
      setIsLoadingTranscript(false)
    }
  }

  const fetchNextTranscript = async () => {
    if (!patientData || isLoadingTranscript || transcripts.length === 0) return
    
    const lastFetchedTranscript = transcripts[transcripts.length - 1]
    setIsLoadingTranscript(true)
    
    try {
      const nextTranscript = await api.getNextTranscript(patientData.user._id, lastFetchedTranscript.id)
      if (nextTranscript) {
        setTranscripts(prev => [...prev, nextTranscript])
      } else {
        // No more transcripts available
        setHasMoreTranscripts(false)
      }
    } catch (err) {
      console.error('Error fetching next transcript:', err)
      // On error, assume no more transcripts
      setHasMoreTranscripts(false)
    } finally {
      setIsLoadingTranscript(false)
    }
  }

  const fetchTranscriptsToIndex = async (targetIndex: number) => {
    if (!patientData || isLoadingTranscript) return
    
    setIsLoadingTranscript(true)
    
    try {
      let currentTranscripts = [...transcripts]
      let stillHasMore = hasMoreTranscripts
      
      // Keep fetching until we have enough transcripts or reach the end
      while (currentTranscripts.length <= targetIndex && stillHasMore) {
        const lastFetchedTranscript = currentTranscripts[currentTranscripts.length - 1]
        const nextTranscript = await api.getNextTranscript(patientData.user._id, lastFetchedTranscript.id)
        
        if (nextTranscript) {
          currentTranscripts = [...currentTranscripts, nextTranscript]
        } else {
          stillHasMore = false
          break
        }
      }
      
      // Update state with all fetched transcripts
      setTranscripts(currentTranscripts)
      setHasMoreTranscripts(stillHasMore)
      
      // If we successfully reached the target index, navigate to it
      if (targetIndex < currentTranscripts.length) {
        setLastVisitTranscript(currentTranscripts[targetIndex].content)
        setTranscriptVersion(currentTranscripts[targetIndex].version)
      }
    } catch (err) {
      console.error('Error fetching transcripts to index:', err)
      setHasMoreTranscripts(false)
    } finally {
      setIsLoadingTranscript(false)
    }
  }

  const goToLatestTranscript = () => {
    const newIndex = 0
    setCurrentTranscriptIndex(newIndex)
    setLastVisitTranscript(transcripts[0]?.content || '')
    setTranscriptVersion(transcripts[0]?.version || 1)
    updateURL('visit-transcript', newIndex)
  }

  const goToPreviousTranscript = () => {
    if (currentTranscriptIndex > 0) {
      const newIndex = currentTranscriptIndex - 1
      setCurrentTranscriptIndex(newIndex)
      setLastVisitTranscript(transcripts[newIndex].content)
      setTranscriptVersion(transcripts[newIndex].version)
      updateURL('visit-transcript', newIndex)
    }
  }

  const goToNextTranscript = async () => {
    const nextIndex = currentTranscriptIndex + 1
    
    // If we need to fetch the next transcript
    if (nextIndex >= transcripts.length) {
      await fetchNextTranscript()
    }
    
    // Check if we have the transcript after fetch
    if (nextIndex < transcripts.length) {
      setCurrentTranscriptIndex(nextIndex)
      setLastVisitTranscript(transcripts[nextIndex].content)
      setTranscriptVersion(transcripts[nextIndex].version)
      updateURL('visit-transcript', nextIndex)
      
      // Prefetch the next one if we're near the end and don't have it yet
      const nextNextIndex = nextIndex + 1
      if (nextNextIndex >= transcripts.length && !isLoadingTranscript) {
        // Don't await this - let it fetch in background
        fetchNextTranscript()
      }
    }
  }

  const updateURL = (tab?: TabType, transcriptIndex?: number) => {
    const currentTab = tab || activeTab
    const currentIndex = transcriptIndex !== undefined ? transcriptIndex : currentTranscriptIndex
    
    if (currentTab === 'visit-transcript' && currentIndex > 0) {
      navigate(`/patients/${patientId}/transcripts/${currentIndex}`, { replace: true })
    } else if (currentTab !== 'summary') {
      navigate(`/patients/${patientId}/${currentTab}`, { replace: true })
    } else {
      navigate(`/patients/${patientId}`, { replace: true })
    }
  }

  const handleTabChange = (tab: TabType) => {
    setActiveTab(tab)
    updateURL(tab, tab === 'visit-transcript' ? 0 : undefined)
    
    // Fetch medical history when switching to medical history tab
    if (tab === 'medical-history' && !medicalHistoryFetched) {
      fetchMedicalHistory()
    }
    
    // Fetch latest transcript when switching to visit transcript tab
    if (tab === 'visit-transcript' && !transcriptsFetched) {
      fetchLatestTranscript()
    }
  }

  const handleSaveMedicalHistory = async () => {
    if (!patientData) return
    
    setIsSaving(true)
    setError(null)
    
    try {
      // Save medical history only
      if (medicalHistory.trim()) {
        const updatedMedicalHistory = await api.updateMedicalHistory(patientData.user._id, {
          content: medicalHistory,
          version: medicalHistoryVersion
        })
        setMedicalHistoryVersion(updatedMedicalHistory.version)
        
        // Update patient data to include the updated medical history
        setPatientData(prev => prev ? {
          ...prev,
          medicalHistory: updatedMedicalHistory
        } : null)
      }
      
    } catch (err) {
      console.error('Error saving medical history:', err)
      if (err instanceof ApiError) {
        setError(`Failed to save medical history: ${err.message}`)
      } else {
        setError('Failed to save medical history. Please try again.')
      }
    } finally {
      setIsSaving(false)
    }
  }

  const handleSaveTranscript = async () => {
    if (!patientData) return
    
    setIsSaving(true)
    setError(null)
    
    try {
      // Save or create transcript only
      if (lastVisitTranscript.trim()) {
        if (transcripts.length > 0 && currentTranscriptIndex === 0) {
          // Update existing latest transcript
          const currentTranscript = transcripts[0]
          const updatedTranscript = await api.updateTranscript(currentTranscript.id, {
            content: lastVisitTranscript,
            version: transcriptVersion
          })
          setTranscriptVersion(updatedTranscript.version)
          
          // Update the transcript in our transcripts array
          setTranscripts(prev => prev.map((t, index) => 
            index === 0 ? updatedTranscript : t
          ))
          
          // Use summary from response if available, otherwise generate new one
          if (updatedTranscript.summary) {
            setAiSummary(updatedTranscript.summary)
          } else {
            const newAiSummary = await api.generateAISummary(
              medicalHistory,
              lastVisitTranscript,
              patientData.user.name
            )
            setAiSummary(newAiSummary)
          }
        } else {
          // Create new transcript
          const newTranscript = await api.createTranscript(patientData.user._id, {
            content: lastVisitTranscript,
            version: transcriptVersion
          })
          setTranscriptVersion(newTranscript.version)
          
          // Add new transcript to the beginning of the array (most recent first)
          setTranscripts(prev => [newTranscript, ...prev])
          setCurrentTranscriptIndex(0)
          
          // Update patient data to include the new transcript
          setPatientData(prev => prev ? {
            ...prev,
            latestTranscript: newTranscript,
            transcripts: [newTranscript, ...prev.transcripts]
          } : null)
          
          // Use summary from response if available, otherwise generate new one
          if (newTranscript.summary) {
            setAiSummary(newTranscript.summary)
          } else {
            const newAiSummary = await api.generateAISummary(
              medicalHistory,
              lastVisitTranscript,
              patientData.user.name
            )
            setAiSummary(newAiSummary)
          }
        }
      }
      
    } catch (err) {
      console.error('Error saving transcript:', err)
      if (err instanceof ApiError && err.status === 409 && err.detail?.detail) {
        // Version conflict detected
        setVersionConflict(err.detail.detail)
        setEditableProposedContent(err.detail.detail.proposed_content)
        setError(null) // Clear general error since we're showing conflict UI
      } else if (err instanceof ApiError) {
        setError(`Failed to save transcript: ${err.message}`)
      } else {
        setError('Failed to save transcript. Please try again.')
      }
    } finally {
      setIsSaving(false)
    }
  }

  const handleResolveConflict = async (resolution: 'current' | 'proposed') => {
    if (!versionConflict || !patientData) return
    
    setIsSaving(true)
    setError(null)
    
    try {
      let contentToSave = ''
      if (resolution === 'current') {
        contentToSave = versionConflict.current_content
      } else {
        contentToSave = editableProposedContent
      }
      
      // Update with the current version number from the server
      const currentTranscript = transcripts[0]
      const updatedTranscript = await api.updateTranscript(currentTranscript.id, {
        content: contentToSave,
        version: versionConflict.current_version
      })
      
      // Update local state
      setLastVisitTranscript(contentToSave)
      setTranscriptVersion(updatedTranscript.version)
      setTranscripts(prev => prev.map((t, index) => 
        index === 0 ? updatedTranscript : t
      ))
      
      // Use summary from response if available, otherwise generate new one
      if (updatedTranscript.summary) {
        setAiSummary(updatedTranscript.summary)
      } else {
        const newAiSummary = await api.generateAISummary(
          medicalHistory,
          contentToSave,
          patientData.user.name
        )
        setAiSummary(newAiSummary)
      }
      
      // Clear conflict state
      setVersionConflict(null)
      setConflictResolution(null)
      setEditableProposedContent('')
      
    } catch (err) {
      console.error('Error resolving conflict:', err)
      if (err instanceof ApiError) {
        setError(`Failed to resolve conflict: ${err.message}`)
      } else {
        setError('Failed to resolve conflict. Please try again.')
      }
    } finally {
      setIsSaving(false)
    }
  }

  const handleCancelConflict = () => {
    if (!versionConflict) return
    
    // Revert to the current server content
    setLastVisitTranscript(versionConflict.current_content)
    setTranscriptVersion(versionConflict.current_version)
    
    // Clear conflict state
    setVersionConflict(null)
    setConflictResolution(null)
    setEditableProposedContent('')
  }

  const handleCreateNewTranscript = async () => {
    if (!patientData) return
    
    setIsSaving(true)
    setError(null)
    
    try {
      // Create a new empty transcript
      const newTranscript = await api.createTranscript(patientData.user._id, {
        content: '',
        version: 1
      })
      
      // Add new transcript to the beginning of the array (most recent first)
      setTranscripts(prev => [newTranscript, ...prev])
      
      // Navigate to the new transcript (index 0)
      setCurrentTranscriptIndex(0)
      setLastVisitTranscript('')
      setTranscriptVersion(1)
      
      // Reset the "has more" state since we now have a new latest transcript
      setHasMoreTranscripts(true)
      
      // Update patient data to include the new transcript
      setPatientData(prev => prev ? {
        ...prev,
        latestTranscript: newTranscript,
        transcripts: [newTranscript, ...prev.transcripts]
      } : null)
      
      // Update URL to show we're on the latest transcript
      updateURL('visit-transcript', 0)
      
    } catch (err) {
      console.error('Error creating new transcript:', err)
      if (err instanceof ApiError) {
        setError(`Failed to create new transcript: ${err.message}`)
      } else {
        setError('Failed to create new transcript. Please try again.')
      }
    } finally {
      setIsSaving(false)
    }
  }

  if (isLoading) {
    return (
      <div className="page-container-center">
        <p>Loading patient data...</p>
      </div>
    )
  }

  if (error) {
    return (
      <div className="page-container">
        <button
          onClick={onBack}
          className="btn btn-secondary btn-back"
        >
          ← Back to Patient Search
        </button>
        <div className="alert alert-error">
          {error}
        </div>
        <button
          onClick={loadPatientData}
          className="btn btn-primary"
        >
          Try Again
        </button>
      </div>
    )
  }

  if (!patientData) {
    return (
      <div className="page-container">
        <button
          onClick={onBack}
          className="btn btn-secondary btn-back"
        >
          ← Back to Patient Search
        </button>
        <p>Patient not found.</p>
      </div>
    )
  }

  const renderTabContent = () => {
    switch (activeTab) {
      case 'summary':
        return (
          <div className="ai-summary-container">
            <h3 className="ai-summary-title">AI Summary</h3>
            {aiSummary ? (
              <div className="ai-summary-content">
                {aiSummary}
              </div>
            ) : (
              <p className="ai-summary-empty">
                No summary available. Save changes to generate an AI summary.
              </p>
            )}
          </div>
        )
      
      case 'medical-history':
        const medicalHistoryData = patientData?.medicalHistory
        
        return (
          <div>
            <div style={{ marginBottom: '12px' }}>
              <h3 style={{ margin: '0 0 4px 0' }}>Medical History</h3>
              <p style={{ margin: 0, fontSize: '12px', color: '#666' }}>
                Version: {medicalHistoryVersion}
                {isLoadingMedicalHistory && ' (Loading...)'}
              </p>
            </div>
            
            {/* Medical History Summary */}
            {medicalHistoryData?.summary && (
              <div style={{
                backgroundColor: '#f0f8ff',
                border: '1px solid #b6d7ff',
                borderRadius: '4px',
                padding: '16px',
                marginBottom: '16px'
              }}>
                <h4 style={{ margin: '0 0 8px 0', color: '#0066cc', fontSize: '14px' }}>
                  Medical History Summary
                </h4>
                <div style={{ 
                  fontSize: '14px', 
                  lineHeight: '1.5', 
                  color: '#333',
                  whiteSpace: 'pre-line'
                }}>
                  {medicalHistoryData.summary}
                </div>
              </div>
            )}
            {isLoadingMedicalHistory ? (
              <div style={{
                width: '100%',
                height: '400px',
                border: '1px solid #ccc',
                borderRadius: '4px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: '#f8f9fa',
                color: '#666'
              }}>
                Loading medical history...
              </div>
            ) : (
              <textarea
                value={medicalHistory}
                onChange={(e) => setMedicalHistory(e.target.value)}
                placeholder="Enter chronic conditions, diagnoses, previous surgeries, medications, etc..."
                style={{
                  width: '100%',
                  height: '400px',
                  padding: '16px',
                  border: '1px solid #ccc',
                  borderRadius: '4px',
                  fontSize: '14px',
                  fontFamily: 'inherit',
                  resize: 'vertical',
                  boxSizing: 'border-box'
                }}
              />
            )}
            <div style={{ marginTop: '20px' }}>
              <button
                onClick={handleSaveMedicalHistory}
                disabled={isSaving || isLoadingMedicalHistory}
                style={{
                  padding: '12px 24px',
                  backgroundColor: (isSaving || isLoadingMedicalHistory) ? '#6c757d' : '#28a745',
                  color: 'white',
                  border: 'none',
                  borderRadius: '4px',
                  cursor: (isSaving || isLoadingMedicalHistory) ? 'not-allowed' : 'pointer',
                  fontSize: '16px',
                  fontWeight: 'bold'
                }}
              >
                {isSaving ? 'Saving...' : 'Save Medical History'}
              </button>
            </div>
          </div>
        )
      
      case 'visit-transcript':
        const currentTranscript = transcripts[currentTranscriptIndex]
        const isLatestTranscript = currentTranscriptIndex === 0
        
        // Can go next if we have the next transcript in memory, 
        // or if we haven't reached the end yet and aren't currently loading
        const hasNextInMemory = currentTranscriptIndex < transcripts.length - 1
        const mightHaveMore = hasMoreTranscripts && !isLoadingTranscript
        const canGoNext = hasNextInMemory || mightHaveMore
        
        return (
          <div>
            {/* Header with navigation */}
            <div style={{ marginBottom: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <h3 style={{ margin: 0 }}>Visit Transcript</h3>
                <div style={{ display: 'flex', gap: '8px' }}>
                  {!isLatestTranscript && (
                    <button
                      onClick={goToLatestTranscript}
                      style={{
                        padding: '6px 12px',
                        backgroundColor: '#28a745',
                        color: 'white',
                        border: 'none',
                        borderRadius: '4px',
                        cursor: 'pointer',
                        fontSize: '14px'
                      }}
                    >
                      Latest
                    </button>
                  )}
                  <button
                    onClick={goToPreviousTranscript}
                    disabled={currentTranscriptIndex === 0}
                    style={{
                      padding: '6px 12px',
                      backgroundColor: currentTranscriptIndex === 0 ? '#6c757d' : '#007bff',
                      color: 'white',
                      border: 'none',
                      borderRadius: '4px',
                      cursor: currentTranscriptIndex === 0 ? 'not-allowed' : 'pointer',
                      fontSize: '14px'
                    }}
                  >
                    ← Previous
                  </button>
                  <button
                    onClick={goToNextTranscript}
                    disabled={!canGoNext}
                    style={{
                      padding: '6px 12px',
                      backgroundColor: !canGoNext ? '#6c757d' : '#007bff',
                      color: 'white',
                      border: 'none',
                      borderRadius: '4px',
                      cursor: !canGoNext ? 'not-allowed' : 'pointer',
                      fontSize: '14px'
                    }}
                  >
                    Next →
                  </button>
                </div>
              </div>
              
              <div style={{ fontSize: '12px', color: '#666' }}>
                Version: {transcriptVersion}
                {currentTranscript && (
                  <span style={{ marginLeft: '16px' }}>
                    Visit Date: {new Date(currentTranscript.visit_timestamp).toLocaleDateString()} {new Date(currentTranscript.visit_timestamp).toLocaleTimeString()}
                  </span>
                )}
                {isLoadingTranscript && <span style={{ marginLeft: '16px' }}>Loading...</span>}
                {!isLatestTranscript && (
                  <span style={{ marginLeft: '16px', color: '#dc3545', fontWeight: 'bold' }}>
                    (View Only - Only latest transcript is editable)
                  </span>
                )}
              </div>
            </div>

            {/* Transcript Summary */}
            {currentTranscript?.summary && (
              <div style={{
                backgroundColor: '#fff8f0',
                border: '1px solid #ffcc99',
                borderRadius: '4px',
                padding: '16px',
                marginBottom: '16px'
              }}>
                <h4 style={{ margin: '0 0 8px 0', color: '#cc6600', fontSize: '14px' }}>
                  Visit Transcript Summary
                </h4>
                <div style={{ 
                  fontSize: '14px', 
                  lineHeight: '1.5', 
                  color: '#333',
                  whiteSpace: 'pre-line'
                }}>
                  {currentTranscript.summary}
                </div>
              </div>
            )}

            {/* Transcript content */}
            {isLoadingTranscript && transcripts.length === 0 ? (
              <div style={{
                width: '100%',
                height: '400px',
                border: '1px solid #ccc',
                borderRadius: '4px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: '#f8f9fa',
                color: '#666'
              }}>
                Loading transcript...
              </div>
            ) : (
              <textarea
                value={lastVisitTranscript}
                onChange={(e) => isLatestTranscript ? setLastVisitTranscript(e.target.value) : undefined}
                placeholder={isLatestTranscript ? "Enter conversation between clinician and patient regarding pain level, daily activities, mental acuity, etc..." : "This transcript is read-only"}
                readOnly={!isLatestTranscript}
                style={{
                  width: '100%',
                  height: '400px',
                  padding: '16px',
                  border: '1px solid #ccc',
                  borderRadius: '4px',
                  fontSize: '14px',
                  fontFamily: 'inherit',
                  resize: 'vertical',
                  boxSizing: 'border-box',
                  backgroundColor: isLatestTranscript ? 'white' : '#f8f9fa',
                  cursor: isLatestTranscript ? 'text' : 'default'
                }}
              />
            )}

            {/* Action buttons */}
            <div style={{ marginTop: '20px', display: 'flex', gap: '12px' }}>
              {/* Save button - only show for latest transcript */}
              {isLatestTranscript && (
                <button
                  onClick={handleSaveTranscript}
                  disabled={isSaving || isLoadingTranscript}
                  style={{
                    padding: '12px 24px',
                    backgroundColor: (isSaving || isLoadingTranscript) ? '#6c757d' : '#28a745',
                    color: 'white',
                    border: 'none',
                    borderRadius: '4px',
                    cursor: (isSaving || isLoadingTranscript) ? 'not-allowed' : 'pointer',
                    fontSize: '16px',
                    fontWeight: 'bold'
                  }}
                >
                  {isSaving ? 'Saving...' : 'Save Visit Transcript'}
                </button>
              )}
              
              {/* New Transcript button */}
              <button
                onClick={handleCreateNewTranscript}
                disabled={isSaving || isLoadingTranscript}
                style={{
                  padding: '12px 24px',
                  backgroundColor: (isSaving || isLoadingTranscript) ? '#6c757d' : '#007bff',
                  color: 'white',
                  border: 'none',
                  borderRadius: '4px',
                  cursor: (isSaving || isLoadingTranscript) ? 'not-allowed' : 'pointer',
                  fontSize: '16px',
                  fontWeight: 'bold'
                }}
              >
                {isSaving ? 'Creating...' : '+ New Transcript'}
              </button>
            </div>
          </div>
        )
      
      default:
        return null
    }
  }

  // Conflict resolution modal
  const renderConflictModal = () => {
    if (!versionConflict) return null
    
    return (
      <div style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000
      }}>
        <div style={{
          backgroundColor: 'white',
          padding: '24px',
          borderRadius: '8px',
          maxWidth: '800px',
          maxHeight: '80vh',
          overflow: 'auto',
          boxShadow: '0 4px 12px rgba(0, 0, 0, 0.15)'
        }}>
          <h3 style={{ margin: '0 0 16px 0', color: '#dc3545' }}>
            Version Conflict Detected
          </h3>
          <p style={{ margin: '0 0 20px 0', color: '#666' }}>
            Another user has modified this transcript while you were editing. Please choose how to resolve this conflict:
          </p>
          
          <div style={{ display: 'flex', gap: '20px', marginBottom: '20px' }}>
            <div style={{ flex: 1 }}>
              <h4 style={{ margin: '0 0 8px 0', color: '#28a745' }}>Server Version (Current)</h4>
              <div style={{
                border: '2px solid #28a745',
                borderRadius: '4px',
                padding: '12px',
                backgroundColor: '#f8fff8',
                fontSize: '14px',
                fontFamily: 'monospace',
                maxHeight: '200px',
                overflow: 'auto',
                whiteSpace: 'pre-wrap'
              }}>
                {versionConflict.current_content}
              </div>
            </div>
            
            <div style={{ flex: 1 }}>
              <h4 style={{ margin: '0 0 8px 0', color: '#007bff' }}>Your Version (Editable)</h4>
              <textarea
                value={editableProposedContent}
                onChange={(e) => setEditableProposedContent(e.target.value)}
                style={{
                  width: '100%',
                  height: '200px',
                  border: '2px solid #007bff',
                  borderRadius: '4px',
                  padding: '12px',
                  backgroundColor: '#f8f9ff',
                  fontSize: '14px',
                  fontFamily: 'monospace',
                  resize: 'none',
                  boxSizing: 'border-box'
                }}
                placeholder="Edit your version here, or copy parts from the server version..."
              />
            </div>
          </div>
          
          <div style={{ marginBottom: '20px' }}>
            <h4 style={{ margin: '0 0 8px 0' }}>Differences:</h4>
            <div style={{
              border: '1px solid #dee2e6',
              borderRadius: '4px',
              padding: '12px',
              backgroundColor: '#f8f9fa',
              fontSize: '12px',
              fontFamily: 'monospace',
              maxHeight: '150px',
              overflow: 'auto'
            }}>
              {versionConflict.content_diff.map((line, index) => (
                <div key={index} style={{ 
                  color: line.startsWith('+') ? '#28a745' : 
                        line.startsWith('-') ? '#dc3545' : 
                        line.startsWith('@@') ? '#6f42c1' : '#333',
                  backgroundColor: line.startsWith('+') ? '#d4edda' : 
                                 line.startsWith('-') ? '#f8d7da' : 'transparent'
                }}>
                  {line}
                </div>
              ))}
            </div>
          </div>
          
          <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
            <button
              onClick={handleCancelConflict}
              disabled={isSaving}
              style={{
                padding: '10px 20px',
                backgroundColor: '#6c757d',
                color: 'white',
                border: 'none',
                borderRadius: '4px',
                cursor: isSaving ? 'not-allowed' : 'pointer'
              }}
            >
              Cancel
            </button>
            <button
              onClick={() => handleResolveConflict('current')}
              disabled={isSaving}
              style={{
                padding: '10px 20px',
                backgroundColor: isSaving ? '#6c757d' : '#28a745',
                color: 'white',
                border: 'none',
                borderRadius: '4px',
                cursor: isSaving ? 'not-allowed' : 'pointer'
              }}
            >
              {isSaving ? 'Saving...' : 'Use Server Version'}
            </button>
            <button
              onClick={() => handleResolveConflict('proposed')}
              disabled={isSaving}
              style={{
                padding: '10px 20px',
                backgroundColor: isSaving ? '#6c757d' : '#007bff',
                color: 'white',
                border: 'none',
                borderRadius: '4px',
                cursor: isSaving ? 'not-allowed' : 'pointer'
              }}
            >
              {isSaving ? 'Saving...' : 'Use My Version'}
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div style={{ padding: '20px', maxWidth: '1200px', margin: '0 auto' }}>
      <button
        onClick={onBack}
        style={{
          padding: '8px 16px',
          backgroundColor: '#6c757d',
          color: 'white',
          border: 'none',
          borderRadius: '4px',
          cursor: 'pointer',
          marginBottom: '20px'
        }}
      >
        ← Back to Patient Search
      </button>

      <div style={{ marginBottom: '30px' }}>
        <h1>{patientData.user.name}</h1>
        <p style={{ color: '#666', fontSize: '16px' }}>
          Date of Birth: {patientData.user.date_of_birth} | Patient ID: {patientData.user._id}
        </p>
      </div>

      {/* Error display */}
      {error && (
        <div style={{
          backgroundColor: '#f8d7da',
          border: '1px solid #f5c6cb',
          color: '#721c24',
          padding: '12px',
          borderRadius: '4px',
          marginBottom: '20px'
        }}>
          {error}
        </div>
      )}

      {/* Tab Navigation */}
      <div style={{ borderBottom: '1px solid #dee2e6', marginBottom: '20px' }}>
        <div style={{ display: 'flex', gap: '0' }}>
          {[
            { id: 'summary', label: 'AI Summary' },
            { id: 'medical-history', label: 'Medical History' },
            { id: 'visit-transcript', label: 'Visit Transcript' }
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => handleTabChange(tab.id as TabType)}
              style={{
                padding: '12px 24px',
                border: 'none',
                backgroundColor: activeTab === tab.id ? '#007bff' : 'transparent',
                color: activeTab === tab.id ? 'white' : '#007bff',
                cursor: 'pointer',
                borderBottom: activeTab === tab.id ? 'none' : '1px solid transparent',
                borderRadius: '4px 4px 0 0',
                fontSize: '14px',
                fontWeight: activeTab === tab.id ? 'bold' : 'normal'
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Tab Content */}
      {renderTabContent()}
      
      {/* Version Conflict Modal */}
      {renderConflictModal()}
    </div>
  )
}