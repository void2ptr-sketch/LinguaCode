import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { buildApiUrl } from '../../../shared/api/api-url';
import { ScormImportService } from './scorm-import.service';

import type { ScormImportResponse } from '../../../shared/api/generated/models';

describe('ScormImportService', () => {
  let service: ScormImportService;
  let httpMock: HttpTestingController;

  const mockResponse: ScormImportResponse = {
    courseId: 42,
    courseTitle: 'Imported Course',
    programCount: 2,
    lessonCount: 5,
    scenarioCount: 10,
    cardCount: 50,
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [ScormImportService],
    });

    service = TestBed.inject(ScormImportService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  describe('import', () => {
    it('should call correct endpoint with file only', async () => {
      const file = new File(['zip-content'], 'package.zip', { type: 'application/zip' });
      const promise = service.import(file);

      const req = httpMock.expectOne(buildApiUrl('/scorm/import'));
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toBeInstanceOf(FormData);

      req.flush({ data: mockResponse });
      const result = await promise;

      expect(result).toEqual(mockResponse);
    });

    it('should include authorId when provided', async () => {
      const file = new File(['zip-content'], 'package.zip', { type: 'application/zip' });
      const promise = service.import(file, { authorId: 7 });

      const req = httpMock.expectOne(
        (request) =>
          request.url === buildApiUrl('/scorm/import') && request.params.get('authorId') === '7',
      );
      expect(req.request.method).toBe('POST');

      req.flush({ data: mockResponse });
      const result = await promise;

      expect(result).toEqual(mockResponse);
    });

    it('should include title when provided', async () => {
      const file = new File(['zip-content'], 'package.zip', { type: 'application/zip' });
      const promise = service.import(file, { title: 'My Course' });

      const req = httpMock.expectOne(
        (request) =>
          request.url === buildApiUrl('/scorm/import') &&
          request.params.get('title') === 'My Course',
      );
      expect(req.request.method).toBe('POST');

      req.flush({ data: mockResponse });
      const result = await promise;

      expect(result).toEqual(mockResponse);
    });

    it('should include both authorId and title when both provided', async () => {
      const file = new File(['zip-content'], 'package.zip', { type: 'application/zip' });
      const promise = service.import(file, { authorId: 3, title: 'Test Course' });

      const req = httpMock.expectOne(
        (request) =>
          request.url === buildApiUrl('/scorm/import') &&
          request.params.get('authorId') === '3' &&
          request.params.get('title') === 'Test Course',
      );
      expect(req.request.method).toBe('POST');

      req.flush({ data: mockResponse });
      const result = await promise;

      expect(result).toEqual(mockResponse);
    });

    it('should handle HTTP errors', async () => {
      const file = new File(['zip-content'], 'package.zip', { type: 'application/zip' });
      const promise = service.import(file);

      const req = httpMock.expectOne(buildApiUrl('/scorm/import'));

      req.flush(
        { message: 'Invalid SCORM package', code: 'BAD_REQUEST' },
        { status: 400, statusText: 'Bad Request' },
      );

      await expect(promise).rejects.toThrow();
    });
  });
});
