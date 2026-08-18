import axios from 'axios';
import type { FileRecord, FolderRecord, UploadInitiateResponse, UploadPart } from '../types/dropbox';

const BASE = 'http://localhost:3002/api/v1';

const api = axios.create({ baseURL: BASE });

// Attach JWT to every request from the token stored in localStorage
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('dropbox_jwt');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// On 401, clear session and force re-login
api.interceptors.response.use(
  (r) => r,
  (err) => {
    if (err.response?.status === 401) {
      localStorage.removeItem('dropbox_jwt');
      localStorage.removeItem('dropbox_user');
      window.location.reload();
    }
    return Promise.reject(err);
  }
);

// Upload APIs
export const uploads = {
  initiate: (data: { name: string; size: number; mimeType: string; folderId?: string }) =>
    api.post<UploadInitiateResponse>('/uploads/initiate', data).then(r => r.data),

  completeMultipart: (uploadId: string, parts: UploadPart[]) =>
    api.post<FileRecord>(`/uploads/${uploadId}/complete-multipart`, { parts }).then(r => r.data),

  completeSingle: (uploadId: string) =>
    api.post<FileRecord>(`/uploads/${uploadId}/complete-single`).then(r => r.data),

  abort: (uploadId: string) =>
    api.post(`/uploads/${uploadId}/abort`).then(r => r.data),

  pause: (uploadId: string, completedParts: UploadPart[]) =>
    api.post(`/uploads/${uploadId}/pause`, { completedParts }).then(r => r.data),

  resume: (uploadId: string) =>
    api.post(`/uploads/${uploadId}/resume`).then(r => r.data),

  refreshPartUrls: (uploadId: string, partNumbers: number[]) =>
    api.post(`/uploads/${uploadId}/refresh-part-urls`, { partNumbers }).then(r => r.data),

  getStatus: (uploadId: string) =>
    api.get(`/uploads/${uploadId}/status`).then(r => r.data),
};

// File APIs
export const files = {
  list: (folderId?: string) =>
    api.get<FileRecord[]>('/files', { params: folderId ? { folderId } : {} }).then(r => r.data),

  get: (id: string) =>
    api.get<FileRecord>(`/files/${id}`).then(r => r.data),

  getDownloadUrl: (id: string) =>
    api.get<{ url: string }>(`/files/${id}/download-url`).then(r => r.data.url),

  rename: (id: string, name: string) =>
    api.patch<FileRecord>(`/files/${id}`, { name }).then(r => r.data),

  move: (id: string, folderId: string | null) =>
    api.patch<FileRecord>(`/files/${id}`, { folderId }).then(r => r.data),

  delete: (id: string) =>
    api.delete(`/files/${id}`).then(r => r.data),
};

// Analytics API
export const analytics = {
  get: () => api.get('/analytics').then(r => r.data),
};

// Folder APIs
export const folders = {
  list: (parentId?: string) =>
    api.get<FolderRecord[]>('/folders', { params: parentId ? { parentId } : {} }).then(r => r.data),

  create: (name: string, parentId?: string) =>
    api.post<FolderRecord>('/folders', { name, parentId }).then(r => r.data),

  getContents: (id: string) =>
    api.get<{ folders: FolderRecord[]; files: FileRecord[] }>(`/folders/${id}/contents`).then(r => r.data),

  rename: (id: string, name: string) =>
    api.patch<FolderRecord>(`/folders/${id}`, { name }).then(r => r.data),

  delete: (id: string) =>
    api.delete(`/folders/${id}`).then(r => r.data),
};
