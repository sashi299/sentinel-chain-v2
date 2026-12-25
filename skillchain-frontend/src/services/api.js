import axios from 'axios'
import { isFirebaseMode } from './firebaseClient'
import { firebaseAxiosAdapter } from './firebaseAdapter'

const baseURL = import.meta.env.VITE_API_URL || 'http://localhost:8000'
const useFirebase = isFirebaseMode()

const instance = axios.create({
  baseURL,
  timeout: 30000,
  ...(useFirebase ? { adapter: firebaseAxiosAdapter } : {}),
})

// Request interceptor to add auth token
instance.interceptors.request.use((config) => {
  const token = localStorage.getItem('token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

// Response interceptor for 401 -> redirect to login (avoid infinite redirect on /login itself)
instance.interceptors.response.use(
  (res) => res,
  (err) => {
    const reqUrl = String(err.config?.url || '')
    if (err.response && err.response.status === 401 && !reqUrl.includes('/api/auth/login') && window.location.pathname !== '/login') {
      localStorage.removeItem('token')
      window.location.href = '/login'
    }
    return Promise.reject(err)
  }
)

export const authAPI = instance
export const certificateAPI = instance
export const fraudAPI = instance
export default instance
