import { useState, useEffect, useCallback, useRef } from 'react';
import { Card, Button, Alert, Badge, EmptyState } from '../../components';
import {
  startScan,
  getScanStatus,
  getScanSummary,
  getScanFiles,
  getScanTree,
  getScanWarnings,
  getScanErrors,
  ScanStatusResponse,
  ScanSummary,
  DirectoryTree,
  ScannedFile,
} from '../../services/api';

type ScanViewState = 'idle' | 'scanning' | 'completed' | 'partial' | 'failed' | 'error';

interface ProjectScanProps {
  projectId: string;
  projectName: string;
}

export function ProjectScan({ projectId, projectName }: ProjectScanProps) {
  const [viewState, setViewState] = useState<ScanViewState>('idle');
  const [status, setStatus] = useState<ScanStatusResponse | null>(null);
  const [summary, setSummary] = useState<ScanSummary | null>(null);
  const [files, setFiles] = useState<ScannedFile[]>([]);
  const [tree, setTree] = useState<DirectoryTree | null>(null);
  const [warnings, setWarnings] = useState<Array<{ code: string; message: string; filePath?: string }>>([]);
  const [errors, setErrors] = useState<Array<{ code: string; message: string; filePath?: string }>>([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'files' | 'tree' | 'warnings'>('files');
  const pollingRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pageSize = 50;

  const stopPolling = useCallback(() => {
    if (pollingRef.current) {
      clearInterval(pollingRef.current);
      pollingRef.current = null;
    }
  }, []);

  const loadScanData = useCallback(async (pid: string) => {
    try {
      const [statusRes, summaryRes, filesRes, treeRes, warningsRes, errorsRes] = await Promise.all([
        getScanStatus(pid),
        getScanSummary(pid),
        getScanFiles(pid, 1, pageSize),
        getScanTree(pid),
        getScanWarnings(pid),
        getScanErrors(pid),
      ]);

      setStatus(statusRes);
      setSummary(summaryRes);
      setFiles(filesRes.files);
      setHasMore(filesRes.hasMore);
      setTree(treeRes);
      setWarnings(warningsRes);
      setErrors(errorsRes);

      if (statusRes.status === 'completed') {
        setViewState('completed');
        stopPolling();
      } else if (statusRes.status === 'partial') {
        setViewState('partial');
        stopPolling();
      } else if (statusRes.status === 'failed') {
        setViewState('failed');
        setErrorMessage('Scan failed. Please retry.');
        stopPolling();
      } else {
        setViewState('scanning');
      }
    } catch (err) {
      setViewState('error');
      setErrorMessage(err instanceof Error ? err.message : 'Failed to load scan data');
      stopPolling();
    }
  }, [stopPolling]);

  const handleStartScan = useCallback(async () => {
    setViewState('scanning');
    setErrorMessage(null);
    setSummary(null);
    setFiles([]);
    setWarnings([]);
    setErrors([]);

    try {
      const result = await startScan(projectId);
      setStatus(result);
      setViewState('scanning');

      stopPolling();
      pollingRef.current = setInterval(async () => {
        try {
          const statusRes = await getScanStatus(projectId);
          setStatus(statusRes);

          if (statusRes.status === 'completed' || statusRes.status === 'partial') {
            stopPolling();
            await loadScanData(projectId);
          } else if (statusRes.status === 'failed') {
            stopPolling();
            setViewState('failed');
            setErrorMessage('Scan failed. Please retry.');
          }
        } catch {
          stopPolling();
          setViewState('error');
          setErrorMessage('Lost connection during scan');
        }
      }, 1000);
    } catch (err) {
      setViewState('error');
      setErrorMessage(err instanceof Error ? err.message : 'Failed to start scan');
    }
  }, [projectId, loadScanData, stopPolling]);

  const handleRetry = useCallback(async () => {
    stopPolling();
    await handleStartScan();
  }, [handleStartScan, stopPolling]);

  const handleLoadMore = useCallback(async () => {
    const nextPage = currentPage + 1;
    try {
      const result = await getScanFiles(projectId, nextPage, pageSize);
      setFiles(prev => [...prev, ...result.files]);
      setCurrentPage(nextPage);
      setHasMore(result.hasMore);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to load more files');
    }
  }, [projectId, currentPage]);

  useEffect(() => {
    loadScanData(projectId);
    return () => stopPolling();
  }, [projectId, loadScanData, stopPolling]);

  const getStatusBadge = (scanStatus: string) => {
    switch (scanStatus) {
      case 'completed':
        return <Badge variant="success">Completed</Badge>;
      case 'partial':
        return <Badge variant="warning">Partial</Badge>;
      case 'failed':
        return <Badge variant="error">Failed</Badge>;
      case 'scanning':
        return <Badge variant="warning">Scanning</Badge>;
      default:
        return <Badge>Unknown</Badge>;
    }
  };

  const formatBytes = (bytes: number): string => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const renderTree = (node: DirectoryTree, depth: number = 0): JSX.Element => {
    const isDir = node.children.length > 0 || node.fileCount > 0;
    return (
      <div key={node.path} style={{ paddingLeft: `${depth * 16}px` }}>
        <div className="tree-node">
          <span className="tree-icon">{isDir ? 'DIR' : 'FILE'}</span>
          <span className="tree-name">{node.name}</span>
          {isDir && <span className="tree-count">({node.fileCount} files)</span>}
        </div>
        {node.children.map(child => renderTree(child, depth + 1))}
      </div>
    );
  };

  const renderFilesTable = () => (
    <div className="table-wrapper">
      <table className="table">
        <thead>
          <tr>
            <th>Path</th>
            <th>Category</th>
            <th>Language</th>
            <th>Size</th>
          </tr>
        </thead>
        <tbody>
          {files.map((file, idx) => (
            <tr key={`${file.relativePath}-${idx}`}>
              <td className="file-path">{file.relativePath}</td>
              <td>
                <Badge variant={file.category === 'source' ? 'success' : file.category === 'generated' ? 'warning' : 'default'}>
                  {file.category}
                </Badge>
              </td>
              <td>{file.language ?? '-'}</td>
              <td>{formatBytes(file.size)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  if (viewState === 'idle') {
    return (
      <div className="project-scan">
        <div className="container">
          <Card title="Project Scan">
            <EmptyState
              title="No scan started"
              description="Start a scan to analyze this project's structure, languages, and dependencies."
            >
              <Button variant="primary" onClick={handleStartScan}>
                Start Scan
              </Button>
            </EmptyState>
          </Card>
        </div>
      </div>
    );
  }

  if (viewState === 'error') {
    return (
      <div className="project-scan">
        <div className="container">
          <Card title="Project Scan">
            <Alert variant="error" title="Scan Error">
              {errorMessage}
            </Alert>
            <div className="form-actions">
              <Button variant="primary" onClick={handleRetry}>
                Retry Scan
              </Button>
            </div>
          </Card>
        </div>
      </div>
    );
  }

  if (viewState === 'failed') {
    return (
      <div className="project-scan">
        <div className="container">
          <Card title="Project Scan">
            <Alert variant="error" title="Scan Failed">
              {errorMessage ?? 'The scan could not be completed. You may retry.'}
            </Alert>
            {errors.length > 0 && (
              <div className="scan-errors">
                {errors.map((err, idx) => (
                  <div key={idx} className="scan-error-item">
                    <strong>{err.code}</strong>: {err.message}
                  </div>
                ))}
              </div>
            )}
            <div className="form-actions">
              <Button variant="primary" onClick={handleRetry}>
                Retry Scan
              </Button>
            </div>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="project-scan">
      <div className="container">
        <div className="page-header">
          <div>
            <h1>Project Scan</h1>
            <p className="page-subtitle">
              {projectName} &middot; {projectId}
            </p>
          </div>
          {status && getStatusBadge(status.status)}
        </div>

        {viewState === 'scanning' && status && (
          <Card title="Scan Progress">
            <div className="scan-progress">
              <div className="progress-bar">
                <div className="progress-fill" style={{ width: `${status.progress}%` }} />
              </div>
              <p className="scan-progress-text">
                Scanned {status.filesScanned.toLocaleString()} files
                {status.totalFiles ? ` of ~${status.totalFiles.toLocaleString()}` : ''}
              </p>
            </div>
          </Card>
        )}

        {summary && (
          <>
            <div className="scan-summary-grid">
              <Card title="Files">
                <div className="scan-stat">{summary.totalFiles.toLocaleString()}</div>
              </Card>
              <Card title="Directories">
                <div className="scan-stat">{summary.totalDirectories.toLocaleString()}</div>
              </Card>
              <Card title="Total Size">
                <div className="scan-stat">{formatBytes(summary.totalBytes)}</div>
              </Card>
              <Card title="Languages">
                <div className="scan-stat">{summary.languages.length}</div>
              </Card>
              <Card title="Manifests">
                <div className="scan-stat">{summary.manifests.length}</div>
              </Card>
              <Card title="Frameworks">
                <div className="scan-stat">{summary.frameworkEvidence.length}</div>
              </Card>
            </div>

            {summary.languages.length > 0 && (
              <Card title="Languages">
                <div className="language-list">
                  {summary.languages.map(lang => (
                    <div key={lang.name} className="language-item">
                      <span className="language-name">{lang.name}</span>
                      <span className="language-count">{lang.fileCount} files</span>
                      <span className="language-size">{formatBytes(lang.totalBytes)}</span>
                    </div>
                  ))}
                </div>
              </Card>
            )}

            {summary.manifests.length > 0 && (
              <Card title="Manifests & Dependencies">
                <div className="manifest-list">
                  {summary.manifests.map(manifest => (
                    <div key={manifest.relativePath} className="manifest-item">
                      <div className="manifest-header">
                        <span className="manifest-path">{manifest.relativePath}</span>
                        <Badge variant="success">{manifest.format}</Badge>
                      </div>
                      {manifest.dependencies.length > 0 && (
                        <div className="manifest-deps">
                          {manifest.dependencies.slice(0, 20).map(dep => (
                            <span key={dep} className="dep-tag">{dep}</span>
                          ))}
                          {manifest.dependencies.length > 20 && (
                            <span className="dep-more">+{manifest.dependencies.length - 20} more</span>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </Card>
            )}

            {summary.frameworkEvidence.length > 0 && (
              <Card title="Framework Evidence">
                <div className="framework-list">
                  {summary.frameworkEvidence.map(fw => (
                    <div key={fw.name} className="framework-item">
                      <div className="framework-header">
                        <span className="framework-name">{fw.name}</span>
                        <Badge variant={fw.confidence === 'high' ? 'success' : fw.confidence === 'medium' ? 'warning' : 'default'}>
                          {fw.confidence}
                        </Badge>
                      </div>
                      <div className="framework-evidence">
                        {fw.evidence.map((ev, idx) => (
                          <span key={idx} className="evidence-tag">{ev}</span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            )}

            <Card title="Scan Details">
              <div className="scan-tabs">
                <button
                  className={`tab-btn ${activeTab === 'files' ? 'active' : ''}`}
                  onClick={() => setActiveTab('files')}
                >
                  Files ({summary.totalFiles.toLocaleString()})
                </button>
                <button
                  className={`tab-btn ${activeTab === 'tree' ? 'active' : ''}`}
                  onClick={() => setActiveTab('tree')}
                >
                  Directory Tree
                </button>
                <button
                  className={`tab-btn ${activeTab === 'warnings' ? 'active' : ''}`}
                  onClick={() => setActiveTab('warnings')}
                >
                  Warnings ({warnings.length})
                </button>
              </div>

              <div className="tab-content">
                {activeTab === 'files' && (
                  <>
                    {renderFilesTable()}
                    {hasMore && (
                      <div className="load-more">
                        <Button variant="secondary" onClick={handleLoadMore}>
                          Load More ({summary.totalFiles - files.length} remaining)
                        </Button>
                      </div>
                    )}
                  </>
                )}

                {activeTab === 'tree' && tree && (
                  <div className="tree-view">
                    {renderTree(tree)}
                  </div>
                )}

                {activeTab === 'warnings' && (
                  <div className="warnings-list">
                    {warnings.length === 0 ? (
                      <p className="no-warnings">No warnings detected.</p>
                    ) : (
                      warnings.map((warning, idx) => (
                        <div key={idx} className="warning-item">
                          <Badge variant="warning">{warning.code}</Badge>
                          <span className="warning-message">{warning.message}</span>
                          {warning.filePath && (
                            <span className="warning-file">{warning.filePath}</span>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            </Card>

            {viewState === 'partial' && (
              <Alert variant="warning" title="Partial Scan">
                The scan was incomplete due to resource limits. Some files may not have been analyzed.
              </Alert>
            )}
          </>
        )}

        {viewState === 'scanning' && !summary && (
          <Card title="Scanning">
            <div className="scan-progress">
              <div className="progress-bar">
                <div className="progress-fill" style={{ width: `${status?.progress ?? 0}%` }} />
              </div>
              <p className="scan-progress-text">Scanning in progress...</p>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
