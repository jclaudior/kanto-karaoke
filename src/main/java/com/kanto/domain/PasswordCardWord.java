package com.kanto.domain;

import jakarta.persistence.*;

import java.time.Instant;

@Entity
@Table(name = "password_card_words")
public class PasswordCardWord {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "turn_id", nullable = false)
    private PasswordTurn turn;

    @Column(name = "word_order", nullable = false)
    private int wordOrder;

    @Column(name = "word_text", nullable = false, length = 80)
    private String wordText;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private PasswordWordStatus status = PasswordWordStatus.PENDING;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    void onCreate() {
        this.updatedAt = Instant.now();
    }

    @PreUpdate
    void onUpdate() {
        this.updatedAt = Instant.now();
    }

    public Long getId() { return id; }
    public PasswordTurn getTurn() { return turn; }
    public void setTurn(PasswordTurn turn) { this.turn = turn; }
    public int getWordOrder() { return wordOrder; }
    public void setWordOrder(int wordOrder) { this.wordOrder = wordOrder; }
    public String getWordText() { return wordText; }
    public void setWordText(String wordText) { this.wordText = wordText; }
    public PasswordWordStatus getStatus() { return status; }
    public void setStatus(PasswordWordStatus status) { this.status = status; }
    public Instant getUpdatedAt() { return updatedAt; }
}
