import { useState, useRef, useCallback } from 'react';
import { Card, Button, Alert, Badge } from '../../components';
import { importFromZip, importFromGitHub, ImportManifest } from '../../services/api';

type ImportMethod = 'zip' | 'github';
type ImportState = 'idle' | 'uploading' | 'processing' | 'success' | 'error';

export function ProjectImport() {
  const [method, setMethod] = useState<ImportMethod>('zip');
  const [state, setState] = useState<ImportState>('idle');
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [manifest, setManifest] = useState<ImportManifest | null>(null);
  const [githubUrl, setGithubUrl] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileSelect = useCallback((file: File | null) => {
    if (!file) return;

    const validExtensions = ['.zip'];
    const hasValidExtension = validExtensions.some(ext =>
      file.name.toLowerCase().endsWith(ext),
    );

    if (!hasValidExtension) {
      setError('Please select a valid ZIP file.');
      setState('error');
      return;
    }

    const maxSize = 200 * 1024 * 1024;
    if (file.size > maxSize) {
      setError('File exceeds maximum size of 200 MB.');
      setState('error');
      return;
    }

    handleZipUpload(file);
  }, []);

  const handleZipUpload = async (file: File) => {
    setState('uploading');
    setProgress(0);
    setError(null);
    setManifest(null);

    try {
      const result = await importFromZip(file, displayName || undefined, setProgress);
      setManifest(result.manifest);
      setState('success');
      setProgress(100);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed');
      setState('error');
    }
  };

  const handleGitHubImport = async () => {
    if (!githubUrl.trim()) {
      setError('Please enter a GitHub repository URL.');
      setState('error');
      return;
    }

    setState('processing');
    setProgress(0);
    setError(null);
    setManifest(null);

    try {
      const result = await importFromGitHub(githubUrl.trim());
      setManifest(result.manifest);
      setState('success');
      setProgress(100);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed');
      setState('error');
    }
  };

  const handleRetry = () => {
    setState('idle');
    setError(null);
    setManifest(null);
    setProgress(0);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);

    const file = e.dataTransfer.files[0];
    if (file) {
      handleFileSelect(file);
    }
  }, [handleFileSelect]);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  if (state === 'success' && manifest) {
    return (
      <div className="import-success">
        <Card title="Import Successful">
          <Alert variant="success" title="Project imported successfully">
            Your project has been imported and is ready for documentation generation.
          </Alert>

          <div className="import-summary">
            <div className="summary-grid">
              <div className="summary-item">
                <span className="summary-label">Project Name</span>
                <span className="summary-value">{manifest.projectDisplayName}</span>
              </div>
              <div className="summary-item">
                <span className="summary-label">Import Method</span>
                <Badge variant={manifest.importMethod === 'github' ? 'success' : 'warning'}>
                  {manifest.importMethod.toUpperCase()}
                </Badge>
              </div>
              <div className="summary-item">
                <span className="summary-label">Total Files</span>
                <span className="summary-value">{manifest.totalFiles.toLocaleString()}</span>
              </div>
              <div className="summary-item">
                <span className="summary-label">Total Size</span>
                <span className="summary-value">{(manifest.totalBytes / 1024 / 1024).toFixed(2)} MB</span>
              </div>
              <div className="summary-item">
                <span className="summary-label">Directories</span>
                <span className="summary-value">{manifest.directories.length}</span>
              </div>
              <div className="summary-item">
                <span className="summary-label">Status</span>
                <Badge variant={manifest.importStatus === 'complete' ? 'success' : 'warning'}>
                  {manifest.importStatus}
                </Badge>
              </div>
            </div>

            {manifest.warnings.length > 0 && (
              <div className="import-warnings">
                <h4>Warnings</h4>
                <ul>
                  {manifest.warnings.map((warning, i) => (
                    <li key={i}>{warning}</li>
                  ))}
                </ul>
              </div>
            )}

            {manifest.extensions && Object.keys(manifest.extensions).length > 0 && (
              <div className="import-extensions">
                <h4>File Types</h4>
                <div className="extension-tags">
                  {Object.entries(manifest.extensions)
                    .sort((a, b) => b[1] - a[1])
                    .slice(0, 10)
                    .map(([ext, count]) => (
                      <Badge key={ext}>{ext} ({count})</Badge>
                    ))}
                </div>
              </div>
            )}
          </div>

          <div style={{ marginTop: '24px', display: 'flex', gap: '12px' }}>
            <Button variant="primary" onClick={handleRetry}>
              Import Another Project
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="project-import">
      <Card title="Import Project">
        <div className="import-method-selector">
          <button
            type="button"
            className={`method-tab ${method === 'zip' ? 'active' : ''}`}
            onClick={() => setMethod('zip')}
          >
            Upload ZIP
          </button>
          <button
            type="button"
            className={`method-tab ${method === 'github' ? 'active' : ''}`}
            onClick={() => setMethod('github')}
          >
            GitHub Repository
          </button>
        </div>

        <div className="import-form">
          {method === 'zip' ? (
            <div className="zip-upload-section">
              <div className="form-group">
                <label className="label" htmlFor="displayName">
                  Project Name (optional)
                </label>
                <input
                  id="displayName"
                  type="text"
                  className="input"
                  placeholder="My Awesome Project"
                  value={displayName}
                  onChange={e => setDisplayName(e.target.value)}
                  disabled={state === 'uploading' || state === 'processing'}
                />
              </div>

              <div
                className={`drop-zone ${isDragging ? 'dragging' : ''} ${state === 'uploading' ? 'disabled' : ''}`}
                onDrop={handleDrop}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onClick={() => fileInputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={e => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    fileInputRef.current?.click();
                  }
                }}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".zip"
                  onChange={e => handleFileSelect(e.target.files?.[0] || null)}
                  style={{ display: 'none' }}
                />
                <div className="drop-zone-content">
                  <div className="drop-icon">Upload</div>
                  <p className="drop-text">
                    {state === 'uploading'
                      ? `Uploading... ${progress}%`
                      : 'Drag and drop your ZIP file here, or click to browse'}
                  </p>
                  <p className="drop-hint">Maximum file size: 200 MB</p>
                </div>
              </div>

              {state === 'uploading' && (
                <div className="progress-bar">
                  <div className="progress-fill" style={{ width: `${progress}%` }} />
                </div>
              )}

              <div className="form-actions">
                <Button
                  variant="primary"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={state === 'uploading' || state === 'processing'}
                >
                  Select ZIP File
                </Button>
              </div>
            </div>
          ) : (
            <div className="github-import-section">
              <div className="form-group">
                <label className="label" htmlFor="githubUrl">
                  GitHub Repository URL
                </label>
                <input
                  id="githubUrl"
                  type="url"
                  className="input"
                  placeholder="https://github.com/owner/repository"
                  value={githubUrl}
                  onChange={e => setGithubUrl(e.target.value)}
                  disabled={state === 'processing'}
                />
                <p className="field-hint">
                  Supports public repositories. Format: https://github.com/owner/repository
                </p>
              </div>

              <div className="form-actions">
                <Button
                  variant="primary"
                  onClick={handleGitHubImport}
                  disabled={state === 'processing' || !githubUrl.trim()}
                >
                  {state === 'processing' ? 'Importing...' : 'Import Repository'}
                </Button>
              </div>
            </div>
          )}
        </div>

        {error && (
          <div style={{ marginTop: '16px' }}>
            <Alert variant="error" title="Import Failed">
              {error}
            </Alert>
          </div>
        )}

        {state === 'error' && (
          <div style={{ marginTop: '16px' }}>
            <Button variant="secondary" onClick={handleRetry}>
              Try Again
            </Button>
          </div>
        )}
      </Card>

      <Card title="Import Information" style={{ marginTop: '24px' }}>
        <div className="import-info">
          <h4>Supported Input Methods</h4>
          <ul>
            <li>
              <strong>ZIP Archive:</strong> Upload a compressed project folder (.zip). Maximum size: 200 MB.
            </li>
            <li>
              <strong>GitHub Repository:</strong> Import from a public GitHub repository URL.
            </li>
          </ul>

          <h4>Security</h4>
          <ul>
            <li>All uploads are validated and extracted in an isolated workspace.</li>
            <li>Path traversal and malicious archives are rejected.</li>
            <li>No uploaded code is ever executed.</li>
            <li>Files are scanned for potential secrets before processing.</li>
          </ul>

          <h4>What Happens Next</h4>
          <ul>
            <li>Your project is extracted and a manifest is generated.</li>
            <li>In the next phase, AI analysis will understand your project structure.</li>
            <li>Professional documentation will be generated automatically.</li>
          </ul>
        </div>
      </Card>
    </div>
  );
}
