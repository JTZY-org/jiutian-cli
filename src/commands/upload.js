/**
 * 图片与视频素材上传命令（默认自动压缩）
 */
const { uploadFile } = require('../client/http');
const { printJson } = require('../format/output');

async function uploadMedia(apiPath, filePath, opts = {}) {
  const data = await uploadFile(apiPath, filePath, {
    compress: opts.compress !== false,
  });
  if (opts.json) {
    printJson(data);
    return data;
  }
  console.log(data?.url || JSON.stringify(data, null, 2));
  return data;
}

function uploadImage(filePath, opts) {
  return uploadMedia('/api/upload/image', filePath, opts);
}

function uploadCommentImage(filePath, opts) {
  return uploadMedia('/api/upload/comment-image', filePath, opts);
}

function uploadVideo(filePath, opts) {
  return uploadMedia('/api/upload/video', filePath, opts);
}

module.exports = {
  uploadImage,
  uploadCommentImage,
  uploadVideo,
};
