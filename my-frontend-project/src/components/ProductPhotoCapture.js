import React, { useEffect, useRef, useState } from "react";
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Grid,
  LinearProgress,
  Typography
} from "@mui/material";
import { removeBackground, preload } from "@imgly/background-removal";
import api, { buildApiUrl } from "../api";

const API_URL = buildApiUrl("/produits");
const MAX_SOURCE_SIZE = 20 * 1024 * 1024;
const MAX_BACKGROUND_REMOVAL_TIME = 120000;
const FINAL_IMAGE_SIZE = 1000;
const TARGET_FILE_SIZE = 300 * 1024;

const backgroundRemovalConfig = {
  model: "isnet_quint8",
  publicPath: "https://staticimgly.com/@imgly/background-removal-data/1.7.0/dist/",
  debug: false
};

const loadImage = (blob) => new Promise((resolve, reject) => {
  const objectUrl = URL.createObjectURL(blob);
  const image = new Image();
  image.onload = () => {
    URL.revokeObjectURL(objectUrl);
    resolve(image);
  };
  image.onerror = () => {
    URL.revokeObjectURL(objectUrl);
    reject(new Error("Le navigateur n'a pas pu lire cette image."));
  };
  image.src = objectUrl;
});

const canvasToBlob = (canvas, type, quality) => new Promise((resolve, reject) => {
  canvas.toBlob((blob) => {
    if (blob) {
      resolve(blob);
    } else {
      reject(new Error("Impossible de préparer le fichier image."));
    }
  }, type, quality);
});

const resizeImage = async (file) => {
  const image = await loadImage(file);
  const scale = Math.min(1, 1600 / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));

  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Le navigateur ne peut pas traiter cette image.");
  }
  context.fillStyle = "#FFFFFF";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);

  const blob = await canvasToBlob(canvas, "image/jpeg", 0.9);
  return new File([blob], "product-photo-source.jpg", { type: "image/jpeg" });
};

const getForegroundBounds = (context, width, height) => {
  const pixels = context.getImageData(0, 0, width, height).data;
  let left = width;
  let top = height;
  let right = -1;
  let bottom = -1;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (pixels[(y * width + x) * 4 + 3] > 16) {
        left = Math.min(left, x);
        top = Math.min(top, y);
        right = Math.max(right, x);
        bottom = Math.max(bottom, y);
      }
    }
  }

  if (right < left || bottom < top) {
    return { x: 0, y: 0, width, height };
  }
  return { x: left, y: top, width: right - left + 1, height: bottom - top + 1 };
};

const encodeFinalImage = async (canvas) => {
  let smallestBlob = null;
  const formats = [
    { type: "image/jpeg", qualities: [0.9, 0.85, 0.8, 0.75, 0.7, 0.65], extension: "jpg" },
    { type: "image/webp", qualities: [0.9, 0.85, 0.8, 0.75], extension: "webp" }
  ];

  for (const format of formats) {
    for (const quality of format.qualities) {
      const blob = await canvasToBlob(canvas, format.type, quality);
      if (blob.type !== format.type) {
        break;
      }
      if (!smallestBlob || blob.size < smallestBlob.blob.size) {
        smallestBlob = { blob, extension: format.extension };
      }
      if (blob.size <= TARGET_FILE_SIZE) {
        return new File([blob], `product-photo.${format.extension}`, { type: format.type });
      }
    }
  }

  if (!smallestBlob) {
    throw new Error("Le navigateur ne prend pas en charge l'export de cette image.");
  }
  return new File(
    [smallestBlob.blob],
    `product-photo.${smallestBlob.extension}`,
    { type: smallestBlob.blob.type }
  );
};

const composeProductImage = async (source, removeTransparentMargins) => {
  const image = await loadImage(source);
  const sourceCanvas = document.createElement("canvas");
  sourceCanvas.width = image.naturalWidth;
  sourceCanvas.height = image.naturalHeight;
  const sourceContext = sourceCanvas.getContext("2d", { willReadFrequently: true });
  if (!sourceContext) {
    throw new Error("Le navigateur ne peut pas composer cette image.");
  }
  sourceContext.drawImage(image, 0, 0);

  const bounds = removeTransparentMargins
    ? getForegroundBounds(sourceContext, sourceCanvas.width, sourceCanvas.height)
    : { x: 0, y: 0, width: sourceCanvas.width, height: sourceCanvas.height };

  const canvas = document.createElement("canvas");
  canvas.width = FINAL_IMAGE_SIZE;
  canvas.height = FINAL_IMAGE_SIZE;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Le navigateur ne peut pas composer cette image.");
  }
  context.fillStyle = "#FFFFFF";
  context.fillRect(0, 0, FINAL_IMAGE_SIZE, FINAL_IMAGE_SIZE);

  const margin = FINAL_IMAGE_SIZE * 0.05;
  const scale = Math.min(
    (FINAL_IMAGE_SIZE - margin * 2) / bounds.width,
    (FINAL_IMAGE_SIZE - margin * 2) / bounds.height
  );
  const width = bounds.width * scale;
  const height = bounds.height * scale;
  context.drawImage(
    sourceCanvas,
    bounds.x,
    bounds.y,
    bounds.width,
    bounds.height,
    (FINAL_IMAGE_SIZE - width) / 2,
    (FINAL_IMAGE_SIZE - height) / 2,
    width,
    height
  );

  return encodeFinalImage(canvas);
};

const ProductPhotoCapture = ({ onImageUploaded, disabled = false }) => {
  const cameraInputRef = useRef(null);
  const galleryInputRef = useRef(null);
  const operationIdRef = useRef(0);
  const [open, setOpen] = useState(false);
  const [sourcePreview, setSourcePreview] = useState("");
  const [resultPreview, setResultPreview] = useState("");
  const [preparedFile, setPreparedFile] = useState(null);
  const [processedFile, setProcessedFile] = useState(null);
  const [progress, setProgress] = useState(0);
  const [progressMessage, setProgressMessage] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState("");
  const [sizeWarning, setSizeWarning] = useState("");

  useEffect(() => {
    if (!sourcePreview) return undefined;
    return () => URL.revokeObjectURL(sourcePreview);
  }, [sourcePreview]);

  useEffect(() => {
    if (!resultPreview) return undefined;
    return () => URL.revokeObjectURL(resultPreview);
  }, [resultPreview]);

  const clearSelection = () => {
    operationIdRef.current += 1;
    setSourcePreview("");
    setResultPreview("");
    setPreparedFile(null);
    setProcessedFile(null);
    setProgress(0);
    setProgressMessage("");
    setIsProcessing(false);
    setError("");
    setSizeWarning("");
    if (cameraInputRef.current) cameraInputRef.current.value = "";
    if (galleryInputRef.current) galleryInputRef.current.value = "";
  };

  const closeDialog = () => {
    clearSelection();
    setOpen(false);
  };

  const handleFileSelection = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    clearSelection();
    setOpen(true);
    if (!file.type.startsWith("image/")) {
      setError("Sélectionnez un fichier image valide.");
      return;
    }
    if (file.size > MAX_SOURCE_SIZE) {
      setError("Cette image dépasse 20 Mo. Choisissez une image plus légère.");
      return;
    }

    const operationId = operationIdRef.current;
    setIsProcessing(true);
    setProgressMessage("Réduction de l'image pour le téléphone...");
    let timeoutId;
    const backgroundRemovalTask = (async () => {
      const reducedFile = await resizeImage(file);
      if (operationIdRef.current !== operationId) return;
      setPreparedFile(reducedFile);
      setSourcePreview(URL.createObjectURL(reducedFile));
      setProgressMessage("Téléchargement du modèle de détourage...");
      setProgress(0);

      const config = {
        ...backgroundRemovalConfig,
        progress: (key, current, total) => {
          if (operationIdRef.current !== operationId) return;
          const percentage = total > 0 ? Math.round((current / total) * 100) : 0;
          if (key.startsWith("compute:")) {
            setProgressMessage("Détourage en cours...");
            setProgress(percentage);
            return;
          }
          const progressKey = String(key).toLowerCase();
          const isModel = progressKey.includes("/models/") || progressKey.includes(".onnx");
          setProgressMessage(isModel ? "Téléchargement du modèle..." : "Téléchargement des ressources...");
          setProgress(percentage);
        }
      };

      await preload(config);
      if (operationIdRef.current !== operationId) return;
      setProgressMessage("Détourage en cours...");
      setProgress(null);
      const transparentResult = await removeBackground(reducedFile, config);
      if (operationIdRef.current !== operationId) return;
      const finalFile = await composeProductImage(transparentResult, true);
      if (operationIdRef.current !== operationId) return;
      setProcessedFile(finalFile);
      setResultPreview(URL.createObjectURL(finalFile));
      if (finalFile.size > TARGET_FILE_SIZE) {
        setSizeWarning("L'image reste légèrement supérieure à 300 Ko après compression.");
      }
    })();

    const timeoutTask = new Promise((resolve, reject) => {
      timeoutId = setTimeout(
        () => reject(new Error("Le détourage prend trop de temps. Vous pouvez garder l'original ou reprendre la photo.")),
        MAX_BACKGROUND_REMOVAL_TIME
      );
    });

    try {
      await Promise.race([backgroundRemovalTask, timeoutTask]);
    } catch (processingError) {
      if (operationIdRef.current === operationId) {
        operationIdRef.current += 1;
        setError(processingError.message || "Le détourage a échoué. Vous pouvez garder l'original.");
        setIsProcessing(false);
        setProgressMessage("");
      }
    } finally {
      clearTimeout(timeoutId);
      if (operationIdRef.current === operationId) {
        setIsProcessing(false);
        setProgressMessage("");
      }
    }
  };

  const uploadFinalImage = async (file) => {
    operationIdRef.current += 1;
    setIsUploading(true);
    setIsProcessing(false);
    setProgressMessage("");
    setError("");
    try {
      const uploadData = new FormData();
      uploadData.append("image", file, file.name);
      const response = await api.post(`${API_URL}/upload-image`, uploadData);
      const imageUrl = response.data?.url || response.data?.data?.url;
      if (response.data?.status !== "ok" || typeof imageUrl !== "string") {
        throw new Error(response.data?.msg || "Le stockage n'a pas renvoyé le lien de l'image.");
      }
      onImageUploaded(imageUrl);
      closeDialog();
    } catch (uploadError) {
      setError(uploadError.response?.data?.msg || uploadError.message || "Impossible d'envoyer l'image.");
    } finally {
      setIsUploading(false);
    }
  };

  const keepOriginal = async () => {
    if (!preparedFile || isUploading) return;
    setIsProcessing(true);
    setProgressMessage("Préparation de l'image originale...");
    try {
      const finalFile = await composeProductImage(preparedFile, false);
      if (finalFile.size > TARGET_FILE_SIZE) {
        setSizeWarning("L'image reste légèrement supérieure à 300 Ko après compression.");
      }
      await uploadFinalImage(finalFile);
    } catch (processingError) {
      setError(processingError.message || "Impossible de préparer l'image originale.");
    } finally {
      setIsProcessing(false);
      setProgressMessage("");
    }
  };

  const handleCameraRetake = () => {
    clearSelection();
    cameraInputRef.current?.click();
  };

  return (
    <>
      <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1.5, mt: 2 }}>
        <Button
          variant="contained"
          onClick={() => cameraInputRef.current?.click()}
          disabled={disabled}
        >
          Prendre une photo
        </Button>
        <Button
          variant="outlined"
          onClick={() => galleryInputRef.current?.click()}
          disabled={disabled}
        >
          Choisir une image
        </Button>
      </Box>
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        onChange={handleFileSelection}
      />
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        hidden
        onChange={handleFileSelection}
      />

      <Dialog open={open} onClose={isUploading ? undefined : closeDialog} fullWidth maxWidth="md">
        <DialogTitle>Préparer la photo du produit</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            L'image est réduite sur votre appareil, détourée dans le navigateur, puis placée sur un carré blanc de 1000 × 1000 px.
          </Typography>
          {(isProcessing || isUploading) && (
            <Box sx={{ mb: 2 }}>
              <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 1 }}>
                <CircularProgress size={18} />
                <Typography variant="body2">
                  {isUploading ? "Envoi sécurisé de l'image..." : progressMessage}
                </Typography>
              </Box>
              {isProcessing && (
                <LinearProgress variant={progress === null ? "indeterminate" : "determinate"} value={progress || 0} />
              )}
            </Box>
          )}
          {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
          {sizeWarning && <Alert severity="info" sx={{ mb: 2 }}>{sizeWarning}</Alert>}
          {(sourcePreview || resultPreview) && (
            <Grid container spacing={2}>
              {sourcePreview && (
                <Grid item xs={6}>
                  <Typography variant="subtitle2" sx={{ mb: 1 }}>Original réduit</Typography>
                  <Box
                    component="img"
                    src={sourcePreview}
                    alt="Image originale réduite"
                    sx={{ display: "block", width: "100%", maxHeight: 320, objectFit: "contain", bgcolor: "#f3f4f6", borderRadius: 1 }}
                  />
                </Grid>
              )}
              {resultPreview && (
                <Grid item xs={6}>
                  <Typography variant="subtitle2" sx={{ mb: 1 }}>Résultat sur fond blanc</Typography>
                  <Box
                    component="img"
                    src={resultPreview}
                    alt="Produit détouré sur fond blanc"
                    sx={{ display: "block", width: "100%", maxHeight: 320, objectFit: "contain", bgcolor: "#fff", border: "1px solid #e5e7eb", borderRadius: 1 }}
                  />
                </Grid>
              )}
            </Grid>
          )}
        </DialogContent>
        <DialogActions sx={{ flexWrap: "wrap", gap: 1, p: 2 }}>
          <Button onClick={handleCameraRetake} disabled={isProcessing || isUploading}>
            Reprendre la photo
          </Button>
          <Box sx={{ flex: "1 1 auto" }} />
          <Button onClick={closeDialog} disabled={isUploading}>Annuler</Button>
          <Button
            variant="outlined"
            onClick={keepOriginal}
            disabled={!preparedFile || isProcessing || isUploading}
          >
            Garder l'original
          </Button>
          <Button
            variant="contained"
            onClick={() => processedFile && uploadFinalImage(processedFile)}
            disabled={!processedFile || isProcessing || isUploading}
          >
            {isUploading ? "Envoi..." : "Utiliser cette image"}
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
};

export default ProductPhotoCapture;
