import React, { useMemo, useState } from "react";
import { Box, Checkbox, Chip, FormControlLabel, TextField, Typography } from "@mui/material";

export default function CategoryMultiSelect({
  label,
  options,
  selectedIds,
  onChange,
  required = false,
  showPrimary = false
}) {
  const [search, setSearch] = useState("");
  const selected = useMemo(
    () => selectedIds.map((id) => options.find((option) => option._id === id)).filter(Boolean),
    [options, selectedIds]
  );
  const filteredOptions = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase();
    return normalizedSearch
      ? options.filter((option) => option.nom.toLocaleLowerCase().includes(normalizedSearch))
      : options;
  }, [options, search]);

  const toggleOption = (id) => {
    onChange(
      selectedIds.includes(id)
        ? selectedIds.filter((selectedId) => selectedId !== id)
        : [...selectedIds, id]
    );
  };

  return (
    <Box sx={{ mt: 2 }}>
      <Typography variant="subtitle1" sx={{ mb: 1, fontWeight: 700 }}>
        {label}{required ? " *" : ""}
      </Typography>
      {selected.length > 0 && (
        <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1, mb: 1 }}>
          {selected.map((option) => {
            const index = selectedIds.indexOf(option._id);
            return (
              <Chip
                key={option._id}
                label={`${option.nom}${showPrimary && index === 0 ? " (principale)" : ""}`}
                onDelete={() => toggleOption(option._id)}
                color={showPrimary && index === 0 ? "primary" : "default"}
              />
            );
          })}
        </Box>
      )}
      <TextField
        fullWidth
        size="small"
        label={`Rechercher ${label.toLocaleLowerCase()}`}
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        sx={{ mb: 1 }}
      />
      <Box
        role="group"
        aria-label={label}
        sx={{
          maxHeight: 220,
          overflowY: "auto",
          border: "1px solid",
          borderColor: "divider",
          borderRadius: 1,
          px: 1
        }}
      >
        {filteredOptions.map((option) => (
          <FormControlLabel
            key={option._id}
            control={
              <Checkbox
                checked={selectedIds.includes(option._id)}
                onChange={() => toggleOption(option._id)}
                inputProps={{ "aria-label": option.nom }}
              />
            }
            label={option.nom}
            sx={{ display: "flex", minHeight: 44, m: 0 }}
          />
        ))}
        {filteredOptions.length === 0 && (
          <Typography variant="body2" sx={{ py: 1, color: "text.secondary" }}>
            Aucun résultat.
          </Typography>
        )}
      </Box>
    </Box>
  );
}
