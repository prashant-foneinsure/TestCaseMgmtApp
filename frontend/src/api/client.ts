import type { ProblemDetails } from '../types/api';

const TOKEN_STORAGE_KEY = 'tcm_auth_token';

export class ApiError extends Error {
  status: number;
  title?: string;
  detail?: string;
  code?: string;
  errors?: Record<string, string[]>;

  constructor(status: number, message: string, problem?: ProblemDetails) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.title = problem?.title;
    this.detail = problem?.detail;
    this.code = problem?.code;
    this.errors = problem?.errors;
  }
}

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

let unauthorizedHandler: (() => void) | null = null;
let passwordChangeRequiredHandler: (() => void) | null = null;

export function registerAuthHandlers(handlers: {
  onUnauthorized: () => void;
  onPasswordChangeRequired: () => void;
}): () => void {
  unauthorizedHandler = handlers.onUnauthorized;
  passwordChangeRequiredHandler = handlers.onPasswordChangeRequired;

  return () => {
    unauthorizedHandler = null;
    passwordChangeRequiredHandler = null;
  };
}

export interface ApiFetchOptions extends RequestInit {
  skipAuthRedirect?: boolean;
}

export async function apiFetch<T>(path: string, options: ApiFetchOptions = {}): Promise<T> {
  const { skipAuthRedirect = false, headers, ...rest } = options;

  const requestHeaders = new Headers(headers);
  const isFormData = typeof FormData !== 'undefined' && rest.body instanceof FormData;
  if (rest.body && !isFormData && !requestHeaders.has('Content-Type')) {
    requestHeaders.set('Content-Type', 'application/json');
  }

  const token = getStoredToken();
  if (token) {
    requestHeaders.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(path, {
    ...rest,
    headers: requestHeaders,
  });

  if (response.status === 204) {
    return undefined as T;
  }

  const contentType = response.headers.get('content-type') ?? '';
  const isJson = contentType.includes('application/json') || contentType.includes('application/problem+json');

  let payload: unknown = null;
  if (isJson) {
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }
  } else {
    const text = await response.text();
    payload = text || null;
  }

  if (!response.ok) {
    const problem = typeof payload === 'object' && payload !== null ? (payload as ProblemDetails) : undefined;
    const message = extractErrorMessage(response.status, problem, payload);

    if (response.status === 401 && !skipAuthRedirect) {
      unauthorizedHandler?.();
    } else if (response.status === 403 && problem?.code === 'PASSWORD_CHANGE_REQUIRED') {
      passwordChangeRequiredHandler?.();
    }

    throw new ApiError(response.status, message, problem);
  }

  return payload as T;
}

export async function apiFetchBlob(path: string, signal?: AbortSignal): Promise<Blob> {
  const requestHeaders = new Headers();
  const token = getStoredToken();
  if (token) {
    requestHeaders.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(path, {
    method: 'GET',
    headers: requestHeaders,
    signal,
  });

  if (!response.ok) {
    const contentType = response.headers.get('content-type') ?? '';
    const isJson =
      contentType.includes('application/json') || contentType.includes('application/problem+json');
    let payload: unknown = null;
    if (isJson) {
      try {
        payload = await response.json();
      } catch {
        payload = null;
      }
    } else {
      const text = await response.text();
      payload = text || null;
    }

    const problem =
      typeof payload === 'object' && payload !== null ? (payload as ProblemDetails) : undefined;
    const message = extractErrorMessage(response.status, problem, payload);

    if (response.status === 401) {
      unauthorizedHandler?.();
    } else if (response.status === 403 && problem?.code === 'PASSWORD_CHANGE_REQUIRED') {
      passwordChangeRequiredHandler?.();
    }

    throw new ApiError(response.status, message, problem);
  }

  return response.blob();
}

function extractErrorMessage(status: number, problem?: ProblemDetails, rawPayload?: unknown): string {
  if (problem?.detail) {
    return problem.detail;
  }
  if (problem?.errors) {
    const firstFieldErrors = Object.values(problem.errors).flat();
    if (firstFieldErrors.length > 0) {
      return firstFieldErrors[0];
    }
  }
  if (problem?.title) {
    return problem.title;
  }
  if (typeof rawPayload === 'string' && rawPayload.trim().length > 0) {
    return rawPayload;
  }
  if (status === 401) {
    return 'Your session has expired. Please sign in again.';
  }
  if (status === 403) {
    return 'You do not have permission to perform this action.';
  }
  return `Request failed with status ${status}.`;
}
