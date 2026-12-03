import type {
  AuthResponse,
  ChangePasswordRequest,
  LoginRequest,
  UserSummaryDto,
} from '../types/api';
import { apiFetch } from './client';

export function loginApi(request: LoginRequest): Promise<AuthResponse> {
  return apiFetch<AuthResponse>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(request),
    skipAuthRedirect: true,
  });
}

export function changePasswordApi(request: ChangePasswordRequest): Promise<AuthResponse> {
  return apiFetch<AuthResponse>('/api/auth/change-password', {
    method: 'POST',
    body: JSON.stringify(request),
  });
}

export function getMeApi(): Promise<UserSummaryDto> {
  return apiFetch<UserSummaryDto>('/api/auth/me');
}
