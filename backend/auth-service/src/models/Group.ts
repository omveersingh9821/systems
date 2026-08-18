import mongoose, { Document, Schema, Types } from 'mongoose';

export interface IGroup extends Document {
  _id: Types.ObjectId;
  name: string;
  description: string;
  policyIds: Types.ObjectId[];
  memberIds: string[];
  isSystem: boolean;
}

const GroupSchema = new Schema<IGroup>(
  {
    name: { type: String, required: true, unique: true, trim: true },
    description: { type: String, required: true, default: '' },
    policyIds: [{ type: Schema.Types.ObjectId, ref: 'Policy' }],
    memberIds: { type: [String], default: [] },
    isSystem: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export const GroupModel = mongoose.model<IGroup>('Group', GroupSchema);
