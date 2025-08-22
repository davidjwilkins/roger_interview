const API_BASE_URL = 'http://localhost:8000'

export interface User {
  _id: string
  name: string
  date_of_birth: string
  recent_transcript_summary?: string | null
}

// API response for single user GET has 'id' instead of '_id'
interface SingleUserGetResponse {
  id: string
  name: string
  date_of_birth: string
  recent_transcript_summary?: string | null
}

// API response for single user CREATE has '_id' like other endpoints
interface SingleUserCreateResponse {
  _id: string
  name: string
  date_of_birth: string
  recent_transcript_summary?: string | null
}

export interface Transcript {
  id: string
  user_id: string
  version: number
  content: string
  summary?: string
  visit_timestamp: string
}

// API response for transcripts has '_id' instead of 'id'
interface TranscriptApiResponse {
  _id: string
  user_id: string
  version: number
  content: string
  summary?: string | null
  visit_timestamp: string
}

export interface MedicalHistory {
  id: string
  user_id: string
  version: number
  content: string
  summary?: string
}

export interface PatientData {
  user: User
  medicalHistory?: MedicalHistory
  transcripts: Transcript[]
  latestTranscript?: Transcript
}

export interface VersionConflictDetail {
  error: string
  current_version: number
  current_content: string
  current_summary?: string | null
  proposed_content: string
  content_diff: string[]
}

class ApiError extends Error {
  public status: number
  public detail?: any
  
  constructor(status: number, message: string, detail?: any) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.detail = detail
  }
}

async function apiRequest<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const url = `${API_BASE_URL}${endpoint}`
  
  const response = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
    ...options,
  })

  if (!response.ok) {
    let errorDetail = null
    try {
      errorDetail = await response.json()
    } catch {
      // If we can't parse the error response, continue without detail
    }
    throw new ApiError(response.status, `API Error: ${response.statusText}`, errorDetail)
  }

  return response.json()
}

// Helper function to normalize transcript API response
function normalizeTranscript(apiResponse: TranscriptApiResponse): Transcript {
  return {
    id: apiResponse._id,
    user_id: apiResponse.user_id,
    version: apiResponse.version,
    content: apiResponse.content,
    summary: apiResponse.summary || undefined,
    visit_timestamp: apiResponse.visit_timestamp
  }
}

export const api = {
  // User endpoints
  async getUsers(): Promise<User[]> {
    return apiRequest<User[]>('/users')
  },

  async getUser(userId: string): Promise<User> {
    const response = await apiRequest<SingleUserGetResponse>(`/users/${userId}`)
    // Map 'id' to '_id' for consistency with the User interface
    return {
      _id: response.id,
      name: response.name,
      date_of_birth: response.date_of_birth,
      recent_transcript_summary: response.recent_transcript_summary
    }
  },

  async createUser(data: { name: string; date_of_birth: string }): Promise<User> {
    const response = await apiRequest<SingleUserCreateResponse>('/users', {
      method: 'POST',
      body: JSON.stringify(data),
    })
    console.log('createUser API response:', response)
    
    // Validate that we got an ID back
    if (!response._id) {
      throw new Error('API did not return a user ID')
    }
    
    // No mapping needed for create - response already has '_id'
    return {
      _id: response._id,
      name: response.name,
      date_of_birth: response.date_of_birth,
      recent_transcript_summary: response.recent_transcript_summary
    }
  },

  // Get complete patient data (user + medical history + transcripts)
  async getPatientData(userId: string): Promise<PatientData> {
    try {
      const user = await this.getUser(userId)
      
      // For now, we'll need to handle medical history and transcripts
      // Since the API doesn't have dedicated GET endpoints for these,
      // we'll start with empty data and populate on first save
      const patientData: PatientData = {
        user,
        transcripts: [],
        medicalHistory: undefined,
        latestTranscript: undefined
      }

      return patientData
    } catch (error) {
      console.error('Error loading patient data:', error)
      throw error
    }
  },

  // Medical history endpoints
  async getMedicalHistory(userId: string): Promise<MedicalHistory | null> {
    try {
      const response = await apiRequest<MedicalHistory[]>(`/users/${userId}/medical-history`)
      // Return the first (and only) medical history entry, or null if empty
      return response.length > 0 ? response[0] : null
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        return null // No medical history found
      }
      throw error
    }
  },

  async updateMedicalHistory(
    userId: string,
    data: { version?: number; content?: string; summary?: string }
  ): Promise<MedicalHistory> {
    return apiRequest<MedicalHistory>(`/users/${userId}/medical-history`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    })
  },

  // Transcript endpoints
  async getLatestTranscripts(userId: string, limit: number = 2): Promise<Transcript[]> {
    try {
      const response = await apiRequest<TranscriptApiResponse[]>(`/users/${userId}/transcripts?limit=${limit}`)
      return response.map(normalizeTranscript)
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        return []
      }
      throw error
    }
  },

  async getLatestTranscript(userId: string): Promise<Transcript | null> {
    try {
      const response = await apiRequest<TranscriptApiResponse[]>(`/users/${userId}/transcripts?limit=1`)
      return response.length > 0 ? normalizeTranscript(response[0]) : null
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        return null
      }
      throw error
    }
  },

  async getNextTranscript(userId: string, afterTranscriptId: string): Promise<Transcript | null> {
    try {
      const response = await apiRequest<TranscriptApiResponse[]>(`/users/${userId}/transcripts?limit=1&after=${afterTranscriptId}`)
      return response.length > 0 ? normalizeTranscript(response[0]) : null
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        return null
      }
      throw error
    }
  },

  async createTranscript(
    userId: string,
    data: { version: number; content: string; summary?: string }
  ): Promise<Transcript> {
    const response = await apiRequest<TranscriptApiResponse>(`/users/${userId}/transcripts`, {
      method: 'POST',
      body: JSON.stringify(data),
    })
    return normalizeTranscript(response)
  },

  async updateTranscript(
    transcriptId: string,
    data: { version?: number; content?: string; summary?: string }
  ): Promise<Transcript> {
    const response = await apiRequest<TranscriptApiResponse>(`/transcripts/${transcriptId}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    })
    return normalizeTranscript(response)
  },

  // AI Summary generation (mock for now)
  async generateAISummary(
    medicalHistory: string,
    visitTranscript: string,
    patientName: string
  ): Promise<string> {
    // This would be a real API call to an AI service
    // For now, returning a mock summary
    await new Promise(resolve => setTimeout(resolve, 1000)) // Simulate API delay
    
    // Use the parameters to generate a more contextual summary
    const hasHistory = medicalHistory.trim().length > 0
    const hasTranscript = visitTranscript.trim().length > 0
    
    return `Based on the updated information, ${patientName} continues to show good management of chronic conditions. Current treatment plan appears effective.

Key Observations:
${hasHistory ? '• Medical history shows comprehensive care management' : '• Medical history pending documentation'}
${hasTranscript ? '• Recent visit indicates patient engagement and compliance' : '• Recent visit transcript pending'}
• Treatment monitoring and follow-up protocols in place

Next Visit Recommendations:
• Continue current treatment regimen
• Monitor any new symptoms or changes
• Schedule follow-up as appropriate based on condition
• Consider adjustments if patient reports changes in status`
  }
}

export { ApiError }