import mongoose, { Schema, Document, Model } from 'mongoose';
import type { IFile, FileStatus } from '../../../interfaces';

export interface FileDocument extends Omit<IFile, 'id'>, Document {}

const FileSchema = new Schema<FileDocument>(
  {
    userId:     { type: String, required: true, index: true },
    folderId:   { type: String, default: null, index: true },
    name:       { type: String, required: true },
    size:       { type: Number, default: 0 },
    mimeType:   { type: String, default: 'application/octet-stream' },
    storageKey: { type: String, required: true, unique: true },
    status: {
      type: String,
      enum: ['PENDING', 'UPLOADING', 'PAUSED', 'PROCESSING', 'COMPLETED', 'FAILED', 'CANCELLED'] satisfies FileStatus[],
      default: 'PENDING',
    },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform: (_doc, ret) => {
        ret.id = ret._id.toString();
        (ret as any)._id = undefined; delete (ret as any)._id;
        delete (ret as any).__v;
        return ret;
      },
    },
  }
);

export const FileModel: Model<FileDocument> =
  mongoose.models.File || mongoose.model<FileDocument>('File', FileSchema);
