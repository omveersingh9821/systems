import mongoose from 'mongoose';
import { config } from '../../../config';

export async function connect(uri: string): Promise<void> {
  await mongoose.connect(uri);
  console.log(`[${config.service.name}] MongoDB connected → ${uri}`);
}

export { FileModel }          from './models/File';
export { FolderModel }        from './models/Folder';
export { UploadSessionModel } from './models/UploadSession';
export { UserModel }          from './models/User';
