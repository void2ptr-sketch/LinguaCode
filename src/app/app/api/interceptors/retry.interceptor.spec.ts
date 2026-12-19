import {
  HttpClient,
  HttpErrorResponse,
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { environment } from '../../../../environments/environment';
import { retryInterceptor } from './retry.interceptor';

describe('retryInterceptor', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([retryInterceptor])),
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

  it('should pass through non-GET requests without retry', () => {
    let caught: unknown;

    http.post(`${environment.apiUrl}/cards`, {}).subscribe({
      next: () => {
        throw new Error('expected an error, not success');
      },
      error: (error) => {
        caught = error;
      },
    });

    const req = httpMock.expectOne(`${environment.apiUrl}/cards`);
    req.flush(null, { status: 500, statusText: 'Server Error' });

    // Non-GET requests should not be retried — single 500 error
    expect(caught).toBeInstanceOf(HttpErrorResponse);
    expect((caught as HttpErrorResponse).status).toBe(500);
  });

  it('should pass through non-API requests without retry', () => {
    let caught: unknown;

    http.get('/assets/data.json').subscribe({
      next: () => {
        throw new Error('expected an error, not success');
      },
      error: (error) => {
        caught = error;
      },
    });

    const req = httpMock.expectOne('/assets/data.json');
    req.flush(null, { status: 500, statusText: 'Server Error' });

    expect(caught).toBeInstanceOf(HttpErrorResponse);
    expect((caught as HttpErrorResponse).status).toBe(500);
  });

  it('should NOT retry GET on non-retryable 4xx error', () => {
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
    // 4xx is not retryable — should fail immediately
    req.flush({ message: 'Bad request' }, { status: 400, statusText: 'Bad Request' });

    expect(caught).toBeInstanceOf(HttpErrorResponse);
    expect((caught as HttpErrorResponse).status).toBe(400);
  });
});
