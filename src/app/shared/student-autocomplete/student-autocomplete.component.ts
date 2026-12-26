import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, debounceTime, distinctUntilChanged, map, of, Subject, switchMap, tap } from 'rxjs';
import type { Student } from '../../models/student/student.model';
import { STUDENT_STATUS_LABELS } from '../../models/student/student-status.model';
import { StudentService } from '../../service/student-service/student.service';
import { apiError } from '../api-error';

const MIN_LENGTH = 2;
let sequence = 0;

/** Champ combobox : recherche un élève actif côté serveur par nom, prénom ou numéro. */
@Component({
  selector: 'app-student-autocomplete',
  templateUrl: './student-autocomplete.component.html',
  styleUrl: './student-autocomplete.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class StudentAutocompleteComponent {
  readonly establishmentId = input.required<string>();
  readonly label = input('Élève');
  readonly required = input(false);
  readonly disabled = input(false);
  /** Vide le champ après un choix, pour constituer une liste d'élèves. */
  readonly clearOnSelect = input(false);
  /** Élève déjà retenu (lien profond, retour sur l'écran) : affiché dans le champ sans relancer de recherche. */
  readonly initialStudent = input<Student | null>(null);
  readonly selected = output<Student>();
  readonly cleared = output<void>();

  private readonly api = inject(StudentService);
  private readonly searches = new Subject<string>();
  protected readonly id = `student-autocomplete-${++sequence}`;
  protected readonly text = signal('');
  protected readonly results = signal<readonly Student[]>([]);
  protected readonly open = signal(false);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly active = signal(-1);
  private chosen = false;
  /** Un élève transféré ou sorti reste consultable, mais son statut est rappelé. */
  protected departed(student: Student): string { return student.status === 'TRANSFERRED' || student.status === 'LEFT' ? STUDENT_STATUS_LABELS[student.status] : ''; }
  protected readonly tooShort = computed(() => this.text().trim().length < MIN_LENGTH);

  constructor() {
    effect(() => {
      const student = this.initialStudent();
      untracked(() => {
        if (!student || this.clearOnSelect()) return;
        this.text.set(label(student));
        this.chosen = true;
      });
    });
    this.searches.pipe(
      map(value => value.trim()),
      debounceTime(250),
      distinctUntilChanged(),
      tap(value => { this.error.set(null); this.loading.set(value.length >= MIN_LENGTH); }),
      // switchMap abandonne la réponse d'une recherche dépassée.
      switchMap(value => value.length < MIN_LENGTH ? of<Student[]>([]) : this.api.searchStudents(this.establishmentId(), value).pipe(
        catchError((error: unknown) => { this.error.set(apiError(error)); return of<Student[]>([]); }))),
      takeUntilDestroyed()
    ).subscribe(students => {
      this.loading.set(false);
      this.results.set(students.filter(student => student.enabled && student.establishmentId === this.establishmentId()));
      this.active.set(-1);
    });
  }

  protected onInput(event: Event): void {
    this.text.set((event.target as HTMLInputElement).value);
    if (this.chosen) { this.chosen = false; this.cleared.emit(); }
    this.results.set([]);
    this.open.set(true);
    this.searches.next(this.text());
  }

  protected choose(student: Student): void {
    this.open.set(false);
    this.chosen = !this.clearOnSelect();
    this.text.set(this.clearOnSelect() ? '' : label(student));
    this.results.set([]);
    this.searches.next('');
    this.selected.emit(student);
  }

  protected onKeydown(event: KeyboardEvent): void {
    const count = this.results().length;
    if (event.key === 'Escape' && this.open()) { event.stopPropagation(); this.open.set(false); return; }
    if (event.key === 'Enter' && this.open()) {
      // Entrée choisit un résultat ; elle ne doit pas envoyer le formulaire englobant.
      event.preventDefault();
      const student = this.results()[this.active() >= 0 ? this.active() : count === 1 ? 0 : -1];
      if (student) this.choose(student);
      return;
    }
    if (!count || (event.key !== 'ArrowDown' && event.key !== 'ArrowUp')) return;
    event.preventDefault();
    this.open.set(true);
    this.active.update(index => event.key === 'ArrowDown' ? (index + 1) % count : (index <= 0 ? count : index) - 1);
  }
}

function label(student: Student): string { return `${student.firstName} ${student.lastName} · ${student.studentNumber}`; }
