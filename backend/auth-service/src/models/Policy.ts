import mongoose, { Document, Schema, Types } from 'mongoose';

export interface IPolicy extends Document {
  _id: Types.ObjectId;
  name: string;
  description: string;
  permissions: string[];
  isSystem: boolean;
}

const PolicySchema = new Schema<IPolicy>(
  {
    name: { type: String, required: true, unique: true, trim: true },
    description: { type: String, required: true, default: '' },
    permissions: { type: [String], default: [] },
    isSystem: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export const PolicyModel = mongoose.model<IPolicy>('Policy', PolicySchema);
