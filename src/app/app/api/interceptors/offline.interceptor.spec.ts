import {
  HttpClient,
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { environment } from '../../../../environments/environment';
import { offlineInterceptor } from './offline.interceptor';
import { NetworkStatusService } from '../../../shared/api/network-status.service';

describe('offlineInterceptor', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;
  let networkStatus: NetworkStatusService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([offlineInterceptor])),
        provideHttpClientTesting(),
      ],
    });

    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
    networkStatus = TestBed.inject(NetworkStatusService);
  });

  afterEach(() => {
    httpMock.verify();
    TestBed.resetTestingModule();
  });

  it('should pass through when online', () => {
    networkStatus.online.set(true);

    http.get(`${environment.apiUrl}/cards`).subscribe({
      next: () => { throw new Error('expected an error, not success'); },
      error: (error) => {
        // Request reaches the backend mock (which has no handler)
        expect(error.status).toBe(0);
      },
    });

    const req = httpMock.expectOne(`${environment.apiUrl}/cards`);
    req.flush(null, { status: 0, statusText: 'Unknown' });
  });

  it('should reject immediately when offline', () => {
    networkStatus.online.set(false);

    let caught: unknown;

    http.get(`${environment.apiUrl}/cards`).subscribe({
      next: () => { throw new Error('expected an error, not success'); },
      error: (error) => {
        caught = error;
      },
    });

    // No request should reach the backend
    httpMock.expectNone(`${environment.apiUrl}/cards`);

    expect(caught).toBeInstanceOf(Error);
    const err = caught as Error;
    expect(err.message).toContain('Нет соедин');
    expect((caught as { status: number }).status).toBe(0);
  });

  it('should pass through non-API requests regardless of online status', () => {
    networkStatus.online.set(false);

    http.get('/assets/data.json').subscribe({
      next: () => { throw new Error('expected an error, not success'); },
      error: (error) => {
        expect(error.status).toBe(0);
      },
    });

    const req = httpMock.expectOne('/assets/data.json');
    req.flush(null, { status: 0, statusText: 'Unknown' });
  });
});
