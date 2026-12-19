import {
  HttpClient,
  HttpErrorResponse,
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { environment } from '../../../../environments/environment';
import { timeoutInterceptor } from './timeout.interceptor';
import { isApiRequest } from '../../../shared/api/api-url';

describe('timeoutInterceptor', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([timeoutInterceptor])),
        provideHttpClientTesting(),
      ],
    });

    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    TestBed.resetTestingModule();
  });

  it('should be defined', () => {
    expect(timeoutInterceptor).toBeDefined();
    expect(typeof timeoutInterceptor).toBe('function');
  });

  it('should be an HttpInterceptorFn', () => {
    expect(typeof timeoutInterceptor).toBe('function');
  });

  it('should recognize API requests', () => {
    expect(isApiRequest('/api/v1/cards')).toBe(true);
    expect(isApiRequest('/api/v1/scenarios')).toBe(true);
  });

  it('should not recognize non-API URLs', () => {
    expect(isApiRequest('/assets/data.json')).toBe(false);
    expect(isApiRequest('https://example.com/api')).toBe(false);
  });

  it('should pass through non-API requests unchanged', () => {
    let caught: unknown;

    http.get('/assets/data.json').subscribe({
      next: () => { throw new Error('expected an error, not success'); },
      error: (error) => {
        caught = error;
      },
    });

    const req = httpMock.expectOne('/assets/data.json');
    req.flush(null, { status: 0, statusText: 'Unknown' });

    expect(caught).toBeInstanceOf(HttpErrorResponse);
    expect((caught as HttpErrorResponse).status).toBe(0);
  });

  it('should pass through successful API requests', () => {
    let result: unknown;

    http.get(`${environment.apiUrl}/cards`).subscribe({
      next: (data) => {
        result = data;
      },
      error: () => {
        throw new Error('expected success, not error');
      },
    });

    const req = httpMock.expectOne(`${environment.apiUrl}/cards`);
    req.flush({ data: [] });

    expect(result).toEqual({ data: [] });
  });

  it('should pass through API errors without wrapping', () => {
    let caught: unknown;

    http.get(`${environment.apiUrl}/cards`).subscribe({
      next: () => {
        throw new Error('expected an error, not success');
      },
      error: (error) => {
        caught = error;
      },
    });

    const req = httpMock.expectOne(`${environment.apiUrl}/cards`);
    req.flush(
      { message: 'Server error' },
      { status: 500, statusText: 'Server Error' },
    );

    expect(caught).toBeInstanceOf(HttpErrorResponse);
    const httpErr = caught as HttpErrorResponse;
    expect(httpErr.status).toBe(500);
  });
});
