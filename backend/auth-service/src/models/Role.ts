import mongoose, { Document, Schema, Types } from 'mongoose';

export interface IRole extends Document {
  _id: Types.ObjectId;
  name: string;
  description: string;
  policyIds: Types.ObjectId[];
  isSystem: boolean;
}

const RoleSchema = new Schema<IRole>(
  {
    name: { type: String, required: true, unique: true, trim: true },
    description: { type: String, required: true, default: '' },
    policyIds: [{ type: Schema.Types.ObjectId, ref: 'Policy' }],
    isSystem: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export const RoleModel = mongoose.model<IRole>('Role', RoleSchema);
