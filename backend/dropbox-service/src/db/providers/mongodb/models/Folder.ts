import mongoose, { Schema, Document, Model } from 'mongoose';
import type { IFolder } from '../../../interfaces';

export interface FolderDocument extends Omit<IFolder, 'id'>, Document {}

const FolderSchema = new Schema<FolderDocument>(
  {
    userId:   { type: String, required: true, index: true },
    name:     { type: String, required: true },
    parentId: { type: String, default: null, index: true },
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

export const FolderModel: Model<FolderDocument> =
  mongoose.models.Folder || mongoose.model<FolderDocument>('Folder', FolderSchema);
