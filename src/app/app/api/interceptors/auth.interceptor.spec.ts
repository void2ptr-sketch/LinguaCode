import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { authInterceptor } from './auth.interceptor';
import { errorInterceptor } from './error.interceptor';
import { isHttpApiError } from '../../../shared/api/api-error.utils';
import { AuthTokenStorage } from '../../../entities/auth/services/auth-token.storage';
import { AuthStore } from '../../../entities/auth/services/auth.store';

/** Builds a syntactically valid (unsigned) JWT with the given `exp` (seconds). */
const makeJwt = (expSeconds: number): string => {
  const payload = btoa(JSON.stringify({ sub: 'u1', exp: expSeconds }))
    .replace(/=+$/, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
  return `eyJhbGciOiJIUzI1NiJ9.${payload}.fake`;
};

const inSeconds = (offsetMs: number): number => Math.floor((Date.now() + offsetMs) / 1000);

describe('api interceptors', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;
  let tokenStorage: AuthTokenStorage;
  let mockAuthStore: { refreshSession: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    sessionStorage.clear();
    mockAuthStore = { refreshSession: vi.fn().mockResolvedValue(false) };

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor, errorInterceptor])),
        provideHttpClientTesting(),
        { provide: AuthStore, useValue: mockAuthStore },
      ],
    });

    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
    tokenStorage = TestBed.inject(AuthTokenStorage);
  });

  afterEach(() => {
    httpMock.verify();
    sessionStorage.clear();
    TestBed.resetTestingModule();
  });

  it('should attach auth header for api requests when token is valid', () => {
    const token = makeJwt(inSeconds(60_000));
    tokenStorage.write({
      accessToken: token,
      refreshToken: 'refresh-token',
    });

    http.get('/api/scenarios/demo').subscribe();

    const request = httpMock.expectOne('/api/scenarios/demo');
    expect(request.request.headers.get('Authorization')).toBe(`Bearer ${token}`);
    request.flush({ data: [] });
  });

  it('should not attach auth header for api requests when token is missing', () => {
    http.get('/api/scenarios/demo').subscribe();

    const request = httpMock.expectOne('/api/scenarios/demo');
    expect(request.request.headers.has('Authorization')).toBe(false);
    request.flush({ data: [] });
  });

  it('should refresh an expired token before sending the request', async () => {
    const expired = makeJwt(inSeconds(-60_000));
    const fresh = makeJwt(inSeconds(60_000));
    tokenStorage.write({ accessToken: expired, refreshToken: 'refresh-1' });
    mockAuthStore.refreshSession.mockImplementation(async () => {
      tokenStorage.write({ accessToken: fresh, refreshToken: 'refresh-2' });
      return true;
    });

    http.get('/api/scenarios/demo').subscribe();

    // Let the refresh promise resolve and the request be issued.
    for (let i = 0; i < 10; i += 1) {
      await Promise.resolve();
    }

    const request = httpMock.expectOne('/api/scenarios/demo');
    expect(request.request.headers.get('Authorization')).toBe(`Bearer ${fresh}`);
    expect(mockAuthStore.refreshSession).toHaveBeenCalledTimes(1);
    request.flush({ data: [] });
  });

  it('should not send an expired token when refresh fails', async () => {
    tokenStorage.write({
      accessToken: makeJwt(inSeconds(-60_000)),
      refreshToken: 'refresh-1',
    });
    mockAuthStore.refreshSession.mockResolvedValue(false);

    http.get('/api/scenarios/demo').subscribe();

    for (let i = 0; i < 10; i += 1) {
      await Promise.resolve();
    }

    const request = httpMock.expectOne('/api/scenarios/demo');
    expect(request.request.headers.has('Authorization')).toBe(false);
    request.flush({ data: [] });
  });

  it('should not attach the token to auth endpoints', () => {
    tokenStorage.write({
      accessToken: makeJwt(inSeconds(60_000)),
      refreshToken: 'refresh-1',
    });

    http.post('/api/v1/auth/refresh', {}).subscribe();

    const request = httpMock.expectOne('/api/v1/auth/refresh');
    expect(request.request.headers.has('Authorization')).toBe(false);
    expect(mockAuthStore.refreshSession).not.toHaveBeenCalled();
    request.flush({ data: {} });
  });

  it('should skip auth header for fixture requests', () => {
    tokenStorage.write({
      accessToken: makeJwt(inSeconds(60_000)),
      refreshToken: 'refresh-1',
    });

    http.get('/repositories/select-cards.json').subscribe();

    const request = httpMock.expectOne('/repositories/select-cards.json');
    expect(request.request.headers.has('Authorization')).toBe(false);
    request.flush({});
  });

  it('should normalize api errors', () => {
    let caught: unknown;

    http.get('/api/scenarios/missing').subscribe({
      error: (error) => {
        caught = error;
      },
    });

    const request = httpMock.expectOne('/api/scenarios/missing');
    request.flush({ message: 'Не найдено' }, { status: 404, statusText: 'Not Found' });

    expect(isHttpApiError(caught)).toBe(true);
    if (isHttpApiError(caught)) {
      expect(caught.status).toBe(404);
      expect(caught.message).toBe('Не найдено');
    }
  });
});
