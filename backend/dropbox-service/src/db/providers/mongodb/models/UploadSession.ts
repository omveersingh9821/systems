import mongoose, { Schema, Document, Model } from 'mongoose';
import type { IUploadSession } from '../../../interfaces';

export interface UploadSessionDocument extends Omit<IUploadSession, 'id' | 'completedParts'>, Document {
  completedParts: any[];
}

const UploadSessionSchema = new Schema<UploadSessionDocument>(
  {
    fileId:         { type: String, required: true, unique: true, index: true },
    s3UploadId:     { type: String, required: true },
    storageKey:     { type: String, required: true },
    totalChunks:    { type: Number, required: true },
    chunkSize:      { type: Number, required: true },
    completedParts: { type: Schema.Types.Mixed, default: [] },
    status:         { type: String, default: 'uploading' },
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

export const UploadSessionModel: Model<UploadSessionDocument> =
  mongoose.models.UploadSession ||
  mongoose.model<UploadSessionDocument>('UploadSession', UploadSessionSchema);
