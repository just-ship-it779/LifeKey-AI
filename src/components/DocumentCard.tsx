import React from 'react';
import clsx from 'clsx';
import { FileText, Image, FileImage } from 'lucide-react';
import type { MedicalDocument } from '../types';
import {
  formatDate, formatFileSize, getDocumentTypeLabel,
  getDocumentTypeColor, getVerificationLabel, getVerificationColor,
} from '../utils/helpers';

interface DocumentCardProps {
  doc: MedicalDocument;
  onClick?: (doc: MedicalDocument) => void;
  selected?: boolean;
  compact?: boolean;
}

function DocIcon({ fileType }: { fileType: MedicalDocument['fileType'] }) {
  if (fileType === 'jpg' || fileType === 'png') {
    return <Image className="w-5 h-5 text-blue-500" />;
  }
  return <FileText className="w-5 h-5 text-red-500" />;
}

export default function DocumentCard({ doc, onClick, selected, compact }: DocumentCardProps) {
  return (
    <div
      className={clsx(
        'card p-4 cursor-pointer hover:shadow-card-hover transition-shadow duration-150',
        selected && 'ring-2 ring-teal-500',
        compact && 'p-3'
      )}
      onClick={() => onClick?.(doc)}
    >
      <div className="flex items-start gap-3">
        {/* Icon */}
        <div className="w-10 h-10 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-center flex-shrink-0">
          <DocIcon fileType={doc.fileType} />
        </div>

        {/* Info */}
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2 mb-1">
            <p className="text-sm font-medium text-slate-800 truncate">{doc.fileName}</p>
            <span className={clsx('badge flex-shrink-0', getVerificationColor(doc.verificationStatus))}>
              {getVerificationLabel(doc.verificationStatus)}
            </span>
          </div>

          <div className="flex items-center gap-2 flex-wrap mb-1.5">
            <span className={clsx('badge', getDocumentTypeColor(doc.documentType))}>
              {getDocumentTypeLabel(doc.documentType)}
            </span>
            {doc.isDemo && <span className="demo-banner">Demo</span>}
          </div>

          <div className="text-xs text-slate-500 space-y-0.5">
            <p>Date: {formatDate(doc.documentDate)}</p>
            {doc.hospital && <p>Provider: {doc.hospital}</p>}
            {!compact && doc.doctor && <p>Doctor: {doc.doctor}</p>}
            <p>Size: {formatFileSize(doc.fileSize)}</p>
          </div>

          {!compact && doc.summary && (
            <p className="mt-2 text-xs text-slate-600 line-clamp-2 leading-relaxed">
              {doc.summary}
            </p>
          )}

          {!compact && doc.extractedValues && doc.extractedValues.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1">
              {doc.extractedValues.slice(0, 4).map((val) => (
                <span
                  key={val.name}
                  className={clsx(
                    'text-xs px-1.5 py-0.5 rounded border',
                    val.status === 'high' ? 'bg-amber-50 border-amber-200 text-amber-700' :
                    val.status === 'low' ? 'bg-blue-50 border-blue-200 text-blue-700' :
                    val.status === 'critical' ? 'bg-red-50 border-red-200 text-red-700' :
                    'bg-slate-50 border-slate-200 text-slate-600'
                  )}
                >
                  {val.name}: {val.value} {val.unit}
                </span>
              ))}
              {doc.extractedValues.length > 4 && (
                <span className="text-xs text-slate-400">+{doc.extractedValues.length - 4} more</span>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
