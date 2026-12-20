const fs = require('fs');
const path = require('path');
const { v2: cloudinary } = require('cloudinary');

const UPLOADS_DIR = path.join(__dirname, '..', '..', 'uploads');
const STORAGE_DRIVER = (process.env.STORAGE_DRIVER || 'local').trim().toLowerCase();
const CLOUDINARY_FOLDER = (process.env.CLOUDINARY_FOLDER || 'crush-it').trim();

let cloudinaryConfigured = false;

const ensureCloudinary = () => {
  if (cloudinaryConfigured) return;
  const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = process.env;
  if (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_API_KEY || !CLOUDINARY_API_SECRET) {
    throw new Error(
      'STORAGE_DRIVER is set to "cloudinary" but CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, or CLOUDINARY_API_SECRET is missing.'
    );
  }
  cloudinary.config({
    cloud_name: CLOUDINARY_CLOUD_NAME,
    api_key: CLOUDINARY_API_KEY,
    api_secret: CLOUDINARY_API_SECRET,
    secure: true,
  });
  cloudinaryConfigured = true;
};

const isCloudinaryEnabled = () => STORAGE_DRIVER === 'cloudinary';

const uploadBufferToCloudinary = (buffer, { folder = CLOUDINARY_FOLDER, originalname = 'file' } = {}) => {
  ensureCloudinary();
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder,
        resource_type: 'auto',
        use_filename: true,
        unique_filename: true,
        filename_override: path.parse(originalname).name,
      },
      (error, result) => {
        if (error) return reject(error);
        return resolve({
          url: result.secure_url,
          publicId: result.public_id,
          resourceType: result.resource_type || 'image',
        });
      }
    );
    stream.end(buffer);
  });
};

const persistUploadedFile = async (req, subfolder = 'attachments') => {
  if (!req.file) return null;

  if (isCloudinaryEnabled()) {
    const uploaded = await uploadBufferToCloudinary(req.file.buffer, {
      folder: `${CLOUDINARY_FOLDER}/${subfolder}`,
      originalname: req.file.originalname,
    });
    return {
      url: uploaded.url,
      publicId: uploaded.publicId,
      resourceType: uploaded.resourceType,
      provider: 'cloudinary',
    };
  }

  return {
    url: `${req.protocol}://${req.get('host')}/uploads/${req.file.filename}`,
    publicId: null,
    resourceType: null,
    provider: 'local',
  };
};

const deleteLocalUploadByUrl = async (fileUrl) => {
  if (!fileUrl || typeof fileUrl !== 'string') return false;
  try {
    const marker = '/uploads/';
    const idx = fileUrl.indexOf(marker);
    if (idx === -1) return false;
    const filename = path.basename(fileUrl.slice(idx + marker.length));
    if (!filename || filename === '.gitkeep') return false;

    const fullPath = path.join(UPLOADS_DIR, filename);
    if (!fullPath.startsWith(UPLOADS_DIR + path.sep)) return false;

    await fs.promises.unlink(fullPath);
    return true;
  } catch (err) {
    if (err.code !== 'ENOENT') {
      console.error('Failed to clean up local upload:', err.message);
    }
    return false;
  }
};

const deleteStoredFile = async ({ url, publicId, resourceType } = {}) => {
  if (publicId && isCloudinaryEnabled()) {
    try {
      ensureCloudinary();
      await cloudinary.uploader.destroy(publicId, {
        resource_type: resourceType || 'image',
      });
      return true;
    } catch (err) {
      console.error('Failed to clean up Cloudinary file:', err.message);
      return false;
    }
  }
  return deleteLocalUploadByUrl(url);
};

module.exports = {
  UPLOADS_DIR,
  isCloudinaryEnabled,
  persistUploadedFile,
  deleteLocalUploadByUrl,
  deleteStoredFile,
};
