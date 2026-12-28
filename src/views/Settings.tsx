import React, { useState, useEffect } from 'react';
import { Download, Upload, Trash2, ShieldAlert, Check, AlertCircle } from 'lucide-react';
import { saveRequest, getAllRequests, clearAllRequests } from '../utils/db';
import nacl from 'tweetnacl';
import { fromBase64 } from '../utils/crypto';

interface RequestItem {
  id: string;
  publicKey: string;
  secretKey: string;
  createdAt: number;
}

const SettingsView: React.FC = () => {
  const [requests, setRequests] = useState<RequestItem[]>([]);
  const [status, setStatus] = useState<{ type: 'success' | 'error', message: string } | null>(null);

  const loadRequests = async () => {
    try {
      const data = await getAllRequests();
      setRequests(data);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    loadRequests();

    return undefined;
  }, []);


  const showStatus = (type: 'success' | 'error', message: string) => {
    setStatus({ type, message });
    setTimeout(() => setStatus(null), 3000);
  };

  const handleExport = () => {
    try {
      if (requests.length === 0) {
        showStatus('error', 'No data to export.');
        return;
      }
      const data = JSON.stringify(requests, null, 2);
      const blob = new Blob([data], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `capture_backup_${new Date().toISOString().split('T')[0]}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showStatus('success', 'Backup exported successfully!');
    } catch (err) {
      console.error(err);
      showStatus('error', 'Export failed.');
    }
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const text = await file.text();
      const imported: unknown = JSON.parse(text);
      if (!Array.isArray(imported) || imported.length === 0) throw new Error('Invalid format');
      const validated: RequestItem[] = imported.map((value: unknown) => {
        if (!value || typeof value !== 'object') throw new Error('Invalid request entry.');
        const request = value as Partial<RequestItem>;
        if (typeof request.id !== 'string' || !request.id.trim() || request.id.length > 80 ||
            typeof request.publicKey !== 'string' || typeof request.secretKey !== 'string' ||
            !Number.isSafeInteger(request.createdAt) || (request.createdAt ?? 0) <= 0 ||
            (request.createdAt ?? 0) > Date.now() + 5 * 60_000) {
          throw new Error('A request entry has an invalid name, key or creation timestamp.');
        }
        const publicKey = fromBase64(request.publicKey);
        const secretKey = fromBase64(request.secretKey);
        if (publicKey.length !== nacl.box.publicKeyLength || secretKey.length !== nacl.box.secretKeyLength) {
          throw new Error('A request key must contain 32-byte base64 public and private keys.');
        }
        const derived = nacl.box.keyPair.fromSecretKey(secretKey);
        if (!nacl.verify(publicKey, derived.publicKey)) throw new Error('A public/private request-key pair does not match.');
        return {
          id: request.id,
          publicKey: request.publicKey,
          secretKey: request.secretKey,
          createdAt: request.createdAt as number,
        };
      });
      const existingRequests = await getAllRequests();
      const existingById = new Map(existingRequests.map((request) => [request.id, request] as const));
      const conflictingNames = new Set<string>();
      let restoredCount = 0;
      let alreadyPresentCount = 0;

      for (const req of validated) {
        const existing = existingById.get(req.id);
        if (existing) {
          if (existing.publicKey !== req.publicKey || existing.secretKey !== req.secretKey) {
            conflictingNames.add(req.id);
          } else {
            alreadyPresentCount += 1;
          }
          continue;
        }
        await saveRequest(req);
        existingById.set(req.id, req);
        restoredCount += 1;
      }

      await loadRequests();
      const alreadyPresentMessage = alreadyPresentCount
        ? ` ${alreadyPresentCount} matching key(s) were already saved and left unchanged.`
        : '';
      const conflictMessage = conflictingNames.size
        ? ` Skipped ${conflictingNames.size} conflicting request(s) to protect existing keys: ${Array.from(conflictingNames).join(', ')}.`
        : '';
      showStatus('success', `Restored ${restoredCount} key(s).${alreadyPresentMessage}${conflictMessage}`);
      e.target.value = ''; 
    } catch (err) {
      console.error(err);
      showStatus('error', err instanceof Error ? err.message : 'Import failed. Invalid file format.');
    }
  };

  const handleClearAll = async () => {
    if (confirm('CRITICAL: This will erase ALL requests and private keys from this browser. This cannot be undone. Proceed?')) {
      try {
        await clearAllRequests();
        await loadRequests();
        showStatus('success', 'All data has been erased.');
      } catch (err) {
        console.error(err);
        showStatus('error', 'Failed to erase data.');
      }
    }
  };

  return (
    <div className="settings-view">
      <h2>Settings</h2>
      <p style={{ marginBottom: '2rem' }}>Manage your saved request keys and backups.</p>

      {status && (
        <div className="card" style={{ 
          background: status.type === 'success' ? 'rgba(255, 106, 0, 0.12)' : 'rgba(239, 68, 68, 0.12)', 
          border: `1px solid ${status.type === 'success' ? 'rgba(255, 106, 0, 0.35)' : 'rgba(239, 68, 68, 0.35)'}`,
          color: status.type === 'success' ? '#FF8533' : '#FCA5A5',
          display: 'flex',
          gap: '0.75rem',
          animation: 'slideIn 0.3s ease-out',
          marginBottom: '1.5rem'
        }}>
          {status.type === 'success' ? <Check size={20} /> : <AlertCircle size={20} />}
          <p style={{ margin: 0, fontWeight: 600, color: 'inherit' }}>{status.message}</p>
        </div>
      )}

<section className="card">
        <h3>Backup and restore</h3>
        <p>Move your request keys to another device or keep a backup file in a secure location.</p>
        <p style={{ margin: '0 0 1rem', color: '#FF8533', fontSize: '0.8rem', lineHeight: 1.55 }}>
          Warning: The exported .json file contains unencrypted private keys. Keep it private and store it securely.
        </p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <button className="btn btn-outline" onClick={handleExport}>
            <Download size={18} />
            Export Data (.json)
          </button>
          <div style={{ position: 'relative' }}>
            <input 
              type="file" 
              accept=".json" 
              onChange={handleImport}
              style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer', zIndex: 2, marginBottom: 0 }}
            />
            <button className="btn btn-outline" style={{ width: '100%' }}>
              <Upload size={18} />
              Import Data (.json)
            </button>
          </div>
        </div>
      </section>

      <section className="card danger-card" style={{ border: '1px solid rgba(239, 68, 68, 0.35)' }}>
        <h3 style={{ color: '#FCA5A5', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <ShieldAlert size={20} />
          Danger Zone
        </h3>
        <p>Permanently remove all local data from this browser.</p>
        <button className="btn btn-outline danger-button" style={{ color: '#FCA5A5', borderColor: 'rgba(239, 68, 68, 0.4)' }} onClick={handleClearAll}>
          <Trash2 size={18} />
          Erase all local data
        </button>
      </section>
    </div>
  );
};

export default SettingsView;
